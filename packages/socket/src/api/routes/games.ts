import { zValidator } from "@hono/zod-validator"
import { StatusCodes } from "http-status-codes"
import {
  checkGameValidator,
  createGameValidator,
  gameSettingsValidator,
  joinGameValidator,
} from "@razzia/common/validators/game"
import { apiFactory } from "@razzia/socket/api/factory"
import {
  DEFAULT_BODY_LIMIT,
  limitBody,
  requireManager,
  requireSession,
} from "@razzia/socket/api/middleware"
import { i18nHook } from "@razzia/socket/api/validation"
import { authMode } from "@razzia/socket/env"
import { mintJoinTicket } from "@razzia/socket/services/auth"
import { getQuizz } from "@razzia/socket/services/config"
import Game from "@razzia/socket/services/game"
import { getIo } from "@razzia/socket/services/io"
import { localResources } from "@razzia/socket/services/local-resources"
import { setMediaCookie } from "@razzia/socket/services/media-cookie"
import Registry from "@razzia/socket/services/registry"

const routes = apiFactory
  .createApp()
  .use(limitBody(DEFAULT_BODY_LIMIT))
  .post(
    "/",
    requireManager,
    zValidator("json", createGameValidator, i18nHook),
    (c) => {
      const { quizzId } = c.req.valid("json")
      const quizz =
        authMode === "local"
          ? localResources.quiz(c.get("claims"), quizzId).quizz
          : getQuizz().find((q) => q.id === quizzId)

      if (!quizz) {
        return c.json({ error: "errors:quizz.notFound" }, StatusCodes.NOT_FOUND)
      }

      const registry = Registry.getInstance()
      const game = new Game(
        getIo(),
        authMode === "local"
          ? {
              clientId: c.get("claims").sub,
              onResult: (result) =>
                localResources.saveResult(game.gameId, result),
            }
          : c.get("claims").sub,
        quizz,
      )

      if (authMode === "local") {
        localResources.startRun(c.get("claims"), game.gameId, quizzId)
      }

      registry.addGame(game)
      registry.markGameAsEmpty(game)

      return c.json(
        { gameId: game.gameId, inviteCode: game.inviteCode },
        StatusCodes.CREATED,
      )
    },
  )
  .patch(
    "/:gameId/settings",
    requireManager,
    zValidator("json", gameSettingsValidator, i18nHook),
    (c) => {
      const game = Registry.getInstance().getGameById(c.req.param("gameId"))

      if (!game || game.manager.clientId !== c.get("claims").sub) {
        return c.json({ error: "errors:game.notFound" }, StatusCodes.NOT_FOUND)
      }

      if (!game.updateSettings(c.req.valid("json"))) {
        return c.json(
          { error: "errors:game.alreadyStarted" },
          StatusCodes.CONFLICT,
        )
      }

      return c.json({ settings: game.settings })
    },
  )
  .post("/check", zValidator("json", checkGameValidator, i18nHook), (c) => {
    const { inviteCode } = c.req.valid("json")
    const game = Registry.getInstance().getGameByInviteCode(inviteCode)

    if (!game) {
      return c.json({ error: "errors:game.notFound" }, StatusCodes.NOT_FOUND)
    }

    if (game.locked) {
      return c.json({ error: "errors:game.locked" }, StatusCodes.FORBIDDEN)
    }

    return c.json({ generatedUsernames: game.settings.generatedUsernames })
  })
  .post(
    "/join",
    requireSession,
    zValidator("json", joinGameValidator, i18nHook),
    async (c) => {
      const { inviteCode, username, avatar, avatarReady } = c.req.valid("json")
      const game = Registry.getInstance().getGameByInviteCode(inviteCode)

      if (!game) {
        return c.json({ error: "errors:game.notFound" }, StatusCodes.NOT_FOUND)
      }

      const { sub } = c.get("claims")
      setMediaCookie(
        c,
        c.req.header("Authorization")?.slice(7) ?? "",
        c.get("claims").exp,
      )

      if (game.manager.clientId === sub) {
        return c.json(
          { error: "errors:game.managerCannotJoin" },
          StatusCodes.FORBIDDEN,
        )
      }

      const existing = game.players.find((p) => p.clientId === sub)

      if (existing) {
        return c.json({
          gameId: game.gameId,
          ticket: null,
          avatarSetup: null,
          username: existing.username,
        })
      }

      if (game.locked) {
        return c.json({ error: "errors:game.locked" }, StatusCodes.FORBIDDEN)
      }

      if (!game.settings.generatedUsernames && !username) {
        return c.json(
          { error: "errors:auth.usernameTooShort" },
          StatusCodes.BAD_REQUEST,
        )
      }

      const name = game.settings.generatedUsernames ? undefined : username

      if (name && game.isUsernameTaken(name)) {
        return c.json(
          { error: "errors:auth.usernameTaken" },
          StatusCodes.CONFLICT,
        )
      }

      const draft = game.settings.avatars.enabled
        ? game.prepareAvatar(sub, username)
        : null

      if (game.settings.avatars.enabled && !draft) {
        return c.json(
          { error: "errors:game.locked" },
          StatusCodes.TOO_MANY_REQUESTS,
        )
      }

      if (draft && !avatarReady && Date.now() < draft.deadline) {
        return c.json({
          gameId: game.gameId,
          ticket: null,
          username: name ?? null,
          avatarSetup: { ...draft, serverNow: Date.now() },
        })
      }

      let selectedAvatar = draft?.avatar

      if (draft && Date.now() < draft.deadline && avatarReady && avatar) {
        selectedAvatar = avatar
      }

      return c.json({
        avatarSetup: null,
        gameId: game.gameId,
        ticket: await mintJoinTicket(sub, game.gameId, {
          username: draft?.username ?? name,
          avatar: selectedAvatar,
        }),
        username: name ?? null,
      })
    },
  )

export const games = routes
