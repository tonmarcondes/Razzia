import { v7 as uuid } from "uuid"
import type {
  GameResult,
  GameSettings,
  Player,
  Quizz,
  QuizzMode,
} from "@razzia/common/types/game"
import type { Server, Socket } from "@razzia/common/types/game/socket"
import { randomAvatar, type Avatar } from "@razzia/common/avatar"
import { createDefaultGameSettings, EVENTS } from "@razzia/common/constants"
import {
  STATUS,
  type Status,
  type StatusDataMap,
} from "@razzia/common/types/game/status"
import { saveResult } from "@razzia/socket/services/config"
import { CooldownTimer } from "@razzia/socket/services/game/cooldown-timer"
import { PlayerManager } from "@razzia/socket/services/game/player-manager"
import { RoundManager } from "@razzia/socket/services/game/round-manager"
import Registry from "@razzia/socket/services/registry"
import { createInviteCode } from "@razzia/socket/utils/game"
import { createNickname } from "@razzia/socket/utils/nickname"
import { SECOND_MS } from "@razzia/socket/utils/sleep"
import { getClientId } from "@razzia/socket/utils/socket"

const registry = Registry.getInstance()

const MANAGER_GRACE_SECONDS = 30

class Game {
  private avatarDrafts = new Map<
    string,
    { deadline: number; avatar: Avatar; username?: string }
  >()

  prepareAvatar(clientId: string, username?: string) {
    const existing = this.avatarDrafts.get(clientId)

    if (existing) {
      return existing
    }

    if (this.avatarDrafts.size >= 1000) {
      return null
    }

    const draft = {
      deadline: Date.now() + this.settings.avatars.seconds * 1000,
      avatar: randomAvatar(),
      username,
    }
    this.avatarDrafts.set(clientId, draft)

    return draft
  }

  readonly gameId: string
  readonly inviteCode: string
  readonly gameMode: QuizzMode

  private _settings: GameSettings = createDefaultGameSettings()
  private _locked = false

  private readonly io: Server
  private readonly _manager: {
    id: string
    clientId: string
    connected: boolean
  }
  private readonly playerManager: PlayerManager
  private readonly round: RoundManager
  private readonly cooldown: CooldownTimer
  private managerGraceTimer: NodeJS.Timeout | null = null

  private lastBroadcastStatus: {
    name: Status
    data: StatusDataMap[Status]
  } | null = null
  private managerStatus: {
    name: Status
    data: StatusDataMap[Status]
  } | null = null
  private playerStatus = new Map<
    string,
    { name: Status; data: StatusDataMap[Status] }
  >()

  private observationStatus: {
    name: Status
    data: StatusDataMap[Status]
  } | null = null

  observe() {
    const state = this.observationStatus
    const data = state?.data

    return {
      phase: state?.name ?? STATUS.SHOW_ROOM,
      subject: this.appliedQuiz.subject,
      managerConnected: this.manager.connected,
      playerCount: this.players.length,
      connectedPlayers: this.players.filter((p) => p.connected).length,
      ...this.round.progress,
      questionNumber: state ? this.round.progress.questionNumber : 0,
      totalQuestions: this.appliedQuiz.questions.length,
      question: data && "question" in data ? data.question : null,
      answers: data && "answers" in data ? data.answers : [],
      responses: data && "responses" in data ? data.responses : null,
      solutions: data && "solutions" in data ? data.solutions : undefined,
      media: data && "media" in data ? data.media : undefined,
      note: data && "note" in data ? data.note : undefined,
      leaderboard: this.players
        .map(({ username, points, avatar }) => ({ username, points, avatar }))
        .sort((a, b) => b.points - a.points),
    }
  }

  readonly appliedQuiz: Quizz

  constructor(
    io: Server,
    manager:
      | string
      | { clientId: string; onResult: (result: GameResult) => void },
    source: Quizz,
  ) {
    const quizz = structuredClone(source)
    const managerClientId =
      typeof manager === "string" ? manager : manager.clientId
    const onResult = typeof manager === "string" ? saveResult : manager.onResult
    this.appliedQuiz = structuredClone(quizz)
    this.io = io
    this.gameId = uuid()
    this.inviteCode = createInviteCode()
    this.gameMode = quizz.gameMode
    this._manager = {
      id: "",
      clientId: managerClientId,
      connected: false,
    }

    this.cooldown = new CooldownTimer(io, this.gameId)

    this.playerManager = new PlayerManager({
      io,
      gameId: this.gameId,
      gameMode: quizz.gameMode,
      getManagerId: () => this._manager.id,
      isStarted: () => this.started,
    })

    this.round = new RoundManager({
      quizz,
      players: this.playerManager,
      cooldown: this.cooldown,
      io,
      gameId: this.gameId,
      getManagerId: () => this._manager.id,
      broadcast: this.broadcastStatus.bind(this),
      send: this.sendStatus.bind(this),
      onNewQuestion: () => {
        this.playerStatus.clear()
        this.managerStatus = null
      },
      onGameFinished: onResult,
      getSettings: () => this._settings,
    })

    console.log(
      `New game created: ${this.inviteCode} subject: ${quizz.subject}`,
    )
  }

  get manager() {
    return this._manager
  }

  get players(): Player[] {
    return this.playerManager.getAll()
  }

  get started(): boolean {
    return this.round.isStarted()
  }

  get settings(): GameSettings {
    return this._settings
  }

  updateSettings(settings: Partial<GameSettings>): boolean {
    if (this.started) {
      return false
    }

    this._settings = { ...this._settings, ...settings }

    return true
  }

  get locked(): boolean {
    return this._locked
  }

  setLocked(locked: boolean) {
    this._locked = locked
    this.io.to(this._manager.id).emit(EVENTS.MANAGER.LOCK_UPDATED, locked)
  }

  // ── Status broadcasting ──────────────────────────────────────────────────

  private broadcastStatus<T extends Status>(status: T, data: StatusDataMap[T]) {
    const statusData = { name: status, data }
    this.lastBroadcastStatus = statusData
    this.observationStatus = statusData
    this.io.to(this.gameId).emit(EVENTS.GAME.STATUS, statusData)
  }

  private sendStatus<T extends Status>(
    target: string,
    status: T,
    data: StatusDataMap[T],
  ) {
    const statusData = { name: status, data }

    if (this._manager.id === target) {
      this.managerStatus = statusData
      this.observationStatus = statusData
    } else {
      this.playerStatus.set(target, statusData)
    }

    this.io.to(target).emit(EVENTS.GAME.STATUS, statusData)
  }

  // Player actions

  join(socket: Socket, username?: string, avatar?: Avatar): string | null {
    if (this._locked) {
      return "errors:game.locked"
    }

    const chosenUsername = this._settings.generatedUsernames
      ? createNickname(
          this.playerManager.getAll().map((player) => player.username),
        )
      : username

    if (!chosenUsername) {
      return "errors:auth.usernameTooShort"
    }

    const error = this.playerManager.join(
      socket,
      chosenUsername,
      this.settings.avatars.enabled ? (avatar ?? randomAvatar()) : undefined,
    )

    if (!error && this.started) {
      const question = this.round.getReconnectInfo()

      if (question) {
        socket.emit(EVENTS.GAME.UPDATE_QUESTION, question)
      }

      if (this.managerStatus) {
        this.sendStatus(socket.id, STATUS.WAIT, {
          text: "game:waitingForNextQuestion",
        })
      } else if (this.lastBroadcastStatus) {
        socket.emit(EVENTS.GAME.STATUS, this.lastBroadcastStatus)
      }
    }

    return error
  }

  isUsernameTaken(username: string): boolean {
    return this.playerManager.isUsernameTaken(username)
  }

  dispose() {
    this.avatarDrafts.clear()
    this.round.dispose()
    this.playerManager.broadcastCount.cancel()
    this.cooldown.abort()
    this.cancelManagerGrace()
  }

  waitForManager(onTimeout: () => void) {
    this.cancelManagerGrace()
    this.managerGraceTimer = setTimeout(() => {
      this.managerGraceTimer = null

      if (!this._manager.connected && !this.started) {
        onTimeout()
      }
    }, MANAGER_GRACE_SECONDS * SECOND_MS)
  }

  private cancelManagerGrace() {
    if (this.managerGraceTimer) {
      clearTimeout(this.managerGraceTimer)
      this.managerGraceTimer = null
    }
  }

  kickPlayer(playerId: string) {
    if (this.playerManager.kick(playerId)) {
      this.playerStatus.delete(playerId)
    }
  }

  // Reconnect

  reconnect(socket: Socket) {
    const clientId = getClientId(socket)

    if (this._manager.clientId === clientId) {
      this.reconnectManager(socket)

      return
    }

    this.reconnectPlayer(socket)
  }

  private reconnectManager(socket: Socket) {
    const previousSocketId = this._manager.connected ? this._manager.id : null

    socket.join(this.gameId)
    this._manager.id = socket.id
    this._manager.connected = true
    this.cancelManagerGrace()

    if (previousSocketId && previousSocketId !== socket.id) {
      this.io
        .to(previousSocketId)
        .emit(EVENTS.GAME.RESET, "errors:game.managerAlreadyConnected")
      this.io.in(previousSocketId).disconnectSockets(true)
    }

    const status = (() => {
      if (this.managerStatus) {
        return this.managerStatus
      }

      if (this.lastBroadcastStatus) {
        return this.lastBroadcastStatus
      }

      return {
        name: STATUS.SHOW_ROOM,
        data: {
          text: "game:waitingForPlayers",
          inviteCode: this.inviteCode,
        },
      }
    })()

    socket.emit(EVENTS.MANAGER.SUCCESS_RECONNECT, {
      gameId: this.gameId,
      inviteCode: this.inviteCode,
      settings: this._settings,
      locked: this._locked,
      currentQuestion: this.round.getReconnectInfo(),
      status,
      players: this.playerManager.getAll(),
    })
    socket.emit(EVENTS.GAME.TOTAL_PLAYERS, this.playerManager.joinedCount())

    registry.reactivateGame(this.gameId)
    console.log(`Manager reconnected to game ${this.inviteCode}`)
  }

  private reconnectPlayer(socket: Socket) {
    const clientId = getClientId(socket)
    const player = this.playerManager.findByClientId(clientId)

    if (!player) {
      return
    }

    socket.join(this.gameId)

    const oldSocketId = player.id
    const replacesConnection = player.connected && oldSocketId !== socket.id
    this.playerManager.updateSocketId(oldSocketId, socket.id)
    this.round.updatePlayerId(oldSocketId, socket.id)
    player.connected = true
    this.notifyPlayerUpdated(oldSocketId, player)

    if (replacesConnection) {
      this.io.in(oldSocketId).disconnectSockets(true)
    }

    const status = this.playerStatus.get(oldSocketId) ??
      this.lastBroadcastStatus ?? {
        name: STATUS.WAIT,
        data: { text: "game:waitingForPlayers" },
      }

    const oldStatus = this.playerStatus.get(oldSocketId)

    if (oldStatus) {
      this.playerStatus.delete(oldSocketId)
      this.playerStatus.set(socket.id, oldStatus)
    }

    socket.emit(EVENTS.PLAYER.SUCCESS_RECONNECT, {
      gameId: this.gameId,
      gameMode: this.gameMode,
      currentQuestion: this.round.getReconnectInfo(),
      status,
      player: {
        username: player.username,
        points: player.points,
        ...(player.avatar ? { avatar: player.avatar } : {}),
      },
    })
    this.playerManager.broadcastCount()

    console.log(
      `Player ${player.username} reconnected to game ${this.inviteCode}`,
    )
  }

  // Disconnect helpers

  setManagerDisconnected() {
    this._manager.connected = false
  }

  removePlayer(socketId: string): Player | undefined {
    const player = this.playerManager.remove(socketId)

    if (player) {
      this.io.to(this._manager.id).emit(EVENTS.MANAGER.REMOVE_PLAYER, player.id)
      this.playerManager.broadcastCount()
    }

    return player
  }

  setPlayerDisconnected(socketId: string, timedOut = false) {
    this.playerManager.setDisconnected(socketId)
    this.playerManager.broadcastCount()
    this.round.endIfEveryoneAnswered()

    const player = this.playerManager.findById(socketId)

    if (player) {
      this.notifyPlayerUpdated(socketId, player, timedOut)
    }
  }

  private notifyPlayerUpdated(
    previousId: string,
    player: Player,
    timedOut = false,
  ) {
    this.io
      .to(this._manager.id)
      .emit(EVENTS.MANAGER.PLAYER_UPDATED, { previousId, player, timedOut })
  }

  // Game flow

  abortCooldown() {
    this.cooldown.abort()
  }

  async start(socket: Socket) {
    if (!this.started) {
      const away = this.playerManager.getAll().filter((p) => !p.connected)

      for (const player of away) {
        this.removePlayer(player.id)
      }
    }

    await this.round.start(socket)
  }

  selectAnswer(socket: Socket, answerIds: number[]) {
    this.round.selectAnswer(socket, answerIds)
  }

  advance() {
    this.round.advance()
  }
}

export default Game
