import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import type { GameResult } from "@razzia/common/types/game"
import { app } from "@razzia/socket/app"
import {
  getAccounts,
  assertAccountModeReady,
  assertLegacyModeReady,
} from "@razzia/socket/services/accounts"
import { mintToken, verifyToken } from "@razzia/socket/services/auth"
import { getPath } from "@razzia/socket/services/config"
import { setIo } from "@razzia/socket/services/io"
import { localResources } from "@razzia/socket/services/local-resources"
import Registry from "@razzia/socket/services/registry"
import { activateLocalStore } from "@razzia/socket/storage/activation"
import { LocalDatabase } from "@razzia/socket/storage/database"
import {
  inspectLegacy,
  migrateLegacy,
} from "@razzia/socket/storage/legacy-migration"
import { parseLegacyResult } from "@razzia/socket/storage/legacy-validation"
import { createFakeIo } from "@razzia/socket/test/fake-io"
import { createQuestion, createQuizz } from "@razzia/socket/test/fixtures"
import { allocateInviteCode } from "@razzia/socket/utils/game"

vi.mock("@razzia/socket/env", () => ({
  authMode: "local",
  jwtSecret: "synthetic-isolation-secret-with-32-characters",
  managerPassword: "legacy-secret",
  gameSpeed: 10,
}))
const TEMP = "Temporary isolation test password 15!"
const PASS = "Personal isolation test password 16!"
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
)
const fake = createFakeIo()
let admin = "",
  teacherA = "",
  teacherB = "",
  sourceId = "",
  uploaded = ""
const request = (
  route: string,
  options: { method?: string; body?: unknown; token?: string } = {},
) =>
  app.request(`/api/${route}`, {
    method: options.method ?? "GET",
    headers: {
      Authorization: `Bearer ${options.token ?? admin}`,
      "Content-Type": "application/json",
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  })
const login = async (name: string, password: string) => {
  const r = await request("auth/login", {
    method: "POST",
    body: { login: name, password },
  })
  expect(r.status).toBe(200)
  expect(r.headers.get("Set-Cookie")).toContain("HttpOnly")

  return ((await r.json()) as { token: string }).token
}
const complete = async (name: string) => {
  const token = await login(name, TEMP)
  expect(
    (
      await request("auth/password", {
        method: "POST",
        token,
        body: { currentPassword: TEMP, password: PASS },
      })
    ).status,
  ).toBe(200)

  return login(name, PASS)
}
const media = (name: string, token: string, range?: string) =>
  app.request(`/media/${name}`, {
    headers: {
      Cookie: `razzia_media=${token}`,
      ...(range ? { Range: range } : {}),
    },
  })

describe("teacher resource isolation", () => {
  beforeAll(async () => {
    fs.mkdirSync(getPath("quizz"))
    fs.mkdirSync(getPath("media"))
    fs.writeFileSync(getPath("media/retained.png"), PNG)
    fs.writeFileSync(
      getPath("quizz/legacy.json"),
      JSON.stringify({
        id: "legacy",
        ...createQuizz([
          createQuestion({
            media: { url: "/media/retained.png", type: "image" },
          }),
        ]),
      }),
    )
    const store = new LocalDatabase(getPath())
    const inventory = inspectLegacy(getPath())
    migrateLegacy(store, getPath(), inventory.manifestHash)
    store.close()
    const accounts = getAccounts()
    expect(() => assertAccountModeReady()).toThrow()
    await accounts.bootstrap("admin", "Administrator", TEMP)
    const checkCli = () =>
      JSON.parse(
        execFileSync(
          process.execPath,
          ["--import", "tsx", "src/storage/cli.ts", "check", getPath()],
          { cwd: path.resolve(import.meta.dirname, "../.."), encoding: "utf8" },
        ),
      ) as { localModeReady: boolean }
    expect(checkCli().localModeReady).toBe(false)
    activateLocalStore(accounts.store, getPath(), inventory.manifestHash)
    expect(checkCli().localModeReady).toBe(true)
    expect(() => assertAccountModeReady()).not.toThrow()
    expect(() => assertLegacyModeReady()).toThrow("refusing legacy")
    admin = await complete("admin")
    const createTeacher = async (loginName: string) => {
      expect(
        (
          await request("users", {
            method: "POST",
            body: {
              login: loginName,
              displayName: loginName,
              role: "teacher",
              password: TEMP,
            },
          })
        ).status,
      ).toBe(201)
    }
    await Promise.all([createTeacher("teacher-a"), createTeacher("teacher-b")])
    teacherA = await complete("teacher-a")
    teacherB = await complete("teacher-b")
    setIo(fake.io)
  })
  afterAll(() => {
    Registry.getInstance().cleanup()
    getAccounts().store.close()
  })
  it("keeps legacy content private and lets administrators publish and withdraw it", async () => {
    expect((await request("quizz", { token: teacherA })).status).toBe(200)
    expect(await (await request("quizz", { token: teacherA })).json()).toEqual({
      quizz: [],
    })
    expect((await request("quizz/legacy", { token: teacherA })).status).toBe(
      404,
    )
    expect(
      (
        await request("quizz/legacy/visibility", {
          method: "PATCH",
          body: { visibility: "public" },
        })
      ).status,
    ).toBe(204)
    expect((await request("quizz/legacy", { token: teacherA })).status).toBe(
      200,
    )
    expect((await request("quizz/legacy", { token: teacherB })).status).toBe(
      200,
    )
    expect((await media("retained.png", teacherB)).status).toBe(200)
    expect(
      (
        await request("quizz/legacy/visibility", {
          method: "PATCH",
          body: { visibility: "private" },
        })
      ).status,
    ).toBe(204)
    expect((await media("retained.png", teacherA)).status).toBe(404)
    expect((await media("retained.png", teacherB)).status).toBe(404)
  })
  it("assigns imports to the current teacher and rejects forged owner/ID fields and foreign access", async () => {
    const payload = createQuizz([createQuestion()])
    const created = await request("quizz", {
      method: "POST",
      token: teacherA,
      body: { ...payload, id: "legacy", ownerId: "someone-else" },
    })
    expect(created.status).toBe(201)
    sourceId = ((await created.json()) as { id: string }).id
    expect(sourceId).not.toBe("legacy")
    expect(
      (await request(`quizz/${sourceId}`, { token: teacherB })).status,
    ).toBe(404)
    expect(
      (
        await request(`quizz/${sourceId}`, {
          method: "PATCH",
          token: teacherB,
          body: payload,
        })
      ).status,
    ).toBe(404)
    expect(
      (
        await request(`quizz/${sourceId}`, {
          method: "DELETE",
          token: teacherB,
        })
      ).status,
    ).toBe(404)
    expect(
      (
        await request("games", {
          method: "POST",
          token: teacherB,
          body: { quizzId: sourceId },
        })
      ).status,
    ).toBe(404)
    expect((await request("branding", { token: teacherB })).status).toBe(403)
    expect((await request("users", { token: teacherB })).status).toBe(403)
  })
  it("authorizes media bytes, supports ranges and refuses foreign attachment and deletion", async () => {
    const form = new FormData()
    form.append("file", new File([PNG], "own.png", { type: "image/png" }))
    const response = await app.request("/api/media", {
      method: "POST",
      headers: { Authorization: `Bearer ${teacherA}` },
      body: form,
    })
    expect(response.status).toBe(201)
    uploaded = ((await response.json()) as { name: string }).name
    expect((await media(uploaded, teacherB)).status).toBe(404)
    expect((await media(uploaded, admin)).status).toBe(200)
    expect(
      getAccounts()
        .db.prepare(
          "SELECT action,resource_id FROM audit_events WHERE action='media.read' AND resource_id=?",
        )
        .get(uploaded),
    ).toMatchObject({ action: "media.read", resource_id: uploaded })
    const range = await media(uploaded, teacherA, "bytes=0-3")
    expect(range.status).toBe(206)
    expect((await range.arrayBuffer()).byteLength).toBe(4)
    expect(range.headers.get("Cache-Control")).toContain("no-store")
    const payload = createQuizz([
      createQuestion({ media: { url: `/media/${uploaded}`, type: "image" } }),
    ])
    expect(
      (
        await request("quizz", {
          method: "POST",
          token: teacherB,
          body: payload,
        })
      ).status,
    ).toBe(404)
    expect(
      (
        await request(`media/${uploaded}`, {
          method: "DELETE",
          token: teacherB,
        })
      ).status,
    ).toBe(404)
    expect((await request("media", { token: teacherB })).status).toBe(200)
    expect(await (await request("media", { token: teacherB })).json()).toEqual({
      media: [],
    })
  })
  it("keeps game snapshots, player media and reports scoped to the hosting session", async () => {
    expect(
      (
        await request("quizz/legacy/visibility", {
          method: "PATCH",
          body: { visibility: "public" },
        })
      ).status,
    ).toBe(204)
    const response = await request("games", {
      method: "POST",
      token: teacherA,
      body: { quizzId: "legacy" },
    })
    const { gameId } = (await response.json()) as { gameId: string }
    expect(response.status).toBe(201)
    const game = Registry.getInstance().getGameById(gameId)
    expect(game).toBeDefined()
    expect(
      (
        await request(`games/${gameId}/settings`, {
          method: "PATCH",
          token: teacherB,
          body: { answersOnly: true },
        })
      ).status,
    ).toBe(404)
    const anotherLogin = await login("teacher-a", PASS)
    expect(
      (
        await request(`games/${gameId}/settings`, {
          method: "PATCH",
          token: anotherLogin,
          body: { answersOnly: true },
        })
      ).status,
    ).toBe(404)
    const player = await mintToken("class-player", "player")
    expect((await media("retained.png", player.token)).status).toBe(404)
    game?.join(
      fake.createSocket("player-socket", "class-player"),
      "Participant",
    )
    expect((await media("retained.png", player.token)).status).toBe(200)
    const original = game?.appliedQuiz.questions[0].question
    expect(
      (
        await request("quizz/legacy", {
          method: "PATCH",
          body: createQuizz([createQuestion({ question: "Edited later" })]),
        })
      ).status,
    ).toBe(200)
    expect(game?.appliedQuiz.questions[0].question).toBe(original)
    const result: GameResult = {
      id: "report-a",
      gameMode: "quiz",
      subject: "Applied snapshot",
      date: new Date().toISOString(),
      players: [],
      questions: [],
    }
    localResources.saveResult(gameId, result)
    expect(
      (await request("results/report-a", { token: teacherA })).status,
    ).toBe(200)
    expect(
      (await request("results/report-a", { token: teacherB })).status,
    ).toBe(404)
    expect(
      (await request("results/report-a", { method: "DELETE", token: teacherB }))
        .status,
    ).toBe(404)
    expect(
      await (await request("results", { token: teacherB })).json(),
    ).toEqual({ results: [] })
    expect(
      (await request("media/retained.png", { method: "DELETE" })).status,
    ).toBe(409)
    Registry.getInstance().removeGame(gameId)
    expect((await media("retained.png", player.token)).status).toBe(404)
  })
  it("shares public quizzes without granting edits or reports and preserves a running snapshot on withdrawal", async () => {
    const payload = createQuizz([
      createQuestion({ media: { url: `/media/${uploaded}`, type: "image" } }),
    ])
    const created = await request("quizz", {
      method: "POST",
      token: teacherA,
      body: { ...payload, visibility: "public" },
    })
    const { id } = (await created.json()) as { id: string }
    expect((await request(`quizz/${id}`, { token: teacherB })).status).toBe(404)
    expect(
      (
        await request(`quizz/${id}/visibility`, {
          method: "PATCH",
          token: teacherA,
          body: { visibility: "public" },
        })
      ).status,
    ).toBe(204)
    const list = (await (
      await request("quizz", { token: teacherB })
    ).json()) as {
      quizz: Array<{ id: string; canEdit: boolean; visibility: string }>
    }
    expect(list.quizz.find((q) => q.id === id)).toMatchObject({
      canEdit: false,
      visibility: "public",
    })
    expect((await request(`quizz/${id}`, { token: teacherB })).status).toBe(200)
    expect((await media(uploaded, teacherB)).status).toBe(200)
    expect((await media(uploaded, "")).status).toBe(404)
    expect(
      (
        await request(`quizz/${id}`, {
          method: "PATCH",
          token: teacherB,
          body: payload,
        })
      ).status,
    ).toBe(404)
    expect(
      (await request(`quizz/${id}`, { method: "DELETE", token: teacherB }))
        .status,
    ).toBe(404)
    expect(
      (
        await request(`quizz/${id}/visibility`, {
          method: "PATCH",
          token: teacherB,
          body: { visibility: "private" },
        })
      ).status,
    ).toBe(404)
    expect(
      (
        await request(`quizz/${id}`, {
          method: "PATCH",
          token: teacherA,
          body: payload,
        })
      ).status,
    ).toBe(200)
    const started = await request("games", {
      method: "POST",
      token: teacherB,
      body: { quizzId: id },
    })
    expect(started.status).toBe(201)
    const { gameId } = (await started.json()) as { gameId: string }
    const game = Registry.getInstance().getGameById(gameId)
    const player = await mintToken("library-player", "player")
    game?.join(
      fake.createSocket("library-player-socket", "library-player"),
      "Reader",
    )
    expect(
      (
        await request(`quizz/${id}/visibility`, {
          method: "PATCH",
          token: teacherA,
          body: { visibility: "private" },
        })
      ).status,
    ).toBe(204)
    expect((await request(`quizz/${id}`, { token: teacherB })).status).toBe(404)
    expect(
      (
        await request("games", {
          method: "POST",
          token: teacherB,
          body: { quizzId: id },
        })
      ).status,
    ).toBe(404)
    expect((await media(uploaded, player.token)).status).toBe(200)
    expect((await media(uploaded, teacherB)).status).toBe(200)
    localResources.saveResult(gameId, {
      id: "library-report",
      gameMode: "quiz",
      subject: "Hosted public quiz",
      date: new Date().toISOString(),
      players: [],
      questions: [],
    })
    expect(
      (await request("results/library-report", { token: teacherA })).status,
    ).toBe(404)
    expect(
      (await request("results/library-report", { token: teacherB })).status,
    ).toBe(200)
    expect(
      (
        await request(`quizz/${id}/visibility`, {
          method: "PATCH",
          body: { visibility: "public" },
        })
      ).status,
    ).toBe(204)
    Registry.getInstance().removeGame(gameId)
    expect((await media(uploaded, player.token)).status).toBe(404)
    expect(
      (
        await request(`quizz/${id}/owner`, {
          method: "POST",
          body: { ownerId: "someone" },
        })
      ).status,
    ).toBe(404)
  })
  it("records an explicit stop only for the actual hosting session", async () => {
    const created = await request("games", {
      method: "POST",
      token: teacherA,
      body: { quizzId: sourceId },
    })
    const { gameId } = (await created.json()) as { gameId: string }
    const a = await verifyToken(teacherA),
      b = await verifyToken(teacherB)
    expect(() => localResources.stopRun(b, gameId)).toThrow()
    expect(
      getAccounts()
        .db.prepare("SELECT ended_at FROM game_runs WHERE id=?")
        .get(gameId)?.ended_at,
    ).toBeNull()
    localResources.stopRun(a, gameId)
    expect(
      getAccounts()
        .db.prepare("SELECT ended_at FROM game_runs WHERE id=?")
        .get(gameId)?.ended_at,
    ).toEqual(expect.any(String))
    expect(
      getAccounts()
        .db.prepare(
          "SELECT action,actor_id FROM audit_events WHERE action='game.stop' AND resource_id=?",
        )
        .get(gameId),
    ).toMatchObject({
      action: "game.stop",
      actor_id: getAccounts().current(a).id,
    })
    expect(
      getAccounts()
        .db.prepare("SELECT count(*) n FROM results WHERE game_run_id=?")
        .get(gameId)?.n,
    ).toBe(0)
    Registry.getInstance().removeGame(gameId)
  })
  it("preserves fractional estimation answers in stored report snapshots", () => {
    const question = {
      ...createQuestion({
        type: "estimation",
        answers: [],
        solutions: [1.5],
        options: { inputMode: "input", min: 0, max: 3, step: 0.5, margin: 0.5 },
      }),
      playerAnswers: [
        {
          playerName: "Synthetic",
          answerIds: [1.5],
          correct: true,
          points: 1000,
        },
      ],
    }
    const result = parseLegacyResult({
      id: "estimate-report",
      subject: "Estimate",
      date: new Date().toISOString(),
      gameMode: "quiz",
      players: [],
      questions: [question],
    })
    expect(result.questions[0].playerAnswers[0].answerIds).toEqual([1.5])
  })
  it("restricts quiz information and counts actual runs rather than lobbies or edits", async () => {
    const claims = await verifyToken(teacherA)
    const saved = localResources.saveQuiz(
      claims,
      createQuizz([createQuestion()]),
    )
    expect(
      (await request(`quizz/${saved.id}/information`, { token: teacherA }))
        .status,
    ).toBe(404)
    expect(
      (await request(`quizz/${saved.id}/information`, { token: teacherB }))
        .status,
    ).toBe(404)
    const initial = await request(`quizz/${saved.id}/information`)
    expect(initial.headers.get("Cache-Control")).toContain("no-store")
    expect(await initial.json()).toMatchObject({
      creator: "teacher-a",
      gamesPlayed: 0,
    })
    const created = await request("games", {
      method: "POST",
      token: teacherA,
      body: { quizzId: saved.id },
    })
    const { gameId } = (await created.json()) as { gameId: string }
    expect(
      localResources.quizInformation(await verifyToken(admin), saved.id)
        .gamesPlayed,
    ).toBe(0)
    localResources.markRunStarted(gameId)
    localResources.markRunStarted(gameId)
    localResources.saveQuiz(claims, createQuizz([createQuestion()]), saved.id)
    localResources.setVisibility(claims, saved.id, "public")
    const shared = await request(`quizz/${saved.id}/information`, {
      token: teacherB,
    })
    expect(await shared.json()).toMatchObject({
      creator: "teacher-a",
      gamesPlayed: 1,
    })
    localResources.setVisibility(claims, saved.id, "private")
    expect(
      (await request(`quizz/${saved.id}/information`, { token: teacherB }))
        .status,
    ).toBe(404)
    expect(
      localResources.quizInformation(await verifyToken(admin), saved.id)
        .gamesPlayed,
    ).toBe(1)
    localResources.deleteQuiz(claims, saved.id)
    expect((await request(`quizz/${saved.id}/information`)).status).toBe(404)
    Registry.getInstance().removeGame(gameId)
  })

  it("restricts live observation to administrators without joining, controlling or broadcasting", async () => {
    const saved = localResources.saveQuiz(
      await verifyToken(teacherA),
      createQuizz([createQuestion()]),
    )
    const created = await request("games", {
      method: "POST",
      token: teacherA,
      body: { quizzId: saved.id },
    })
    const { gameId } = (await created.json()) as { gameId: string }
    const game = Registry.getInstance().getGameById(gameId)

    if (!game) {
      throw new Error("Missing synthetic game")
    }

    const beforeManager = { ...game.manager },
      beforeEvents = fake.emitted.length
    expect((await request("monitor/games", { token: teacherA })).status).toBe(
      403,
    )
    expect(
      (await request(`monitor/games/${gameId}`, { token: teacherB })).status,
    ).toBe(403)
    expect(
      (
        await request("monitor/games", {
          token: (await mintToken("anonymous", "player")).token,
        })
      ).status,
    ).toBe(401)
    const list = await request("monitor/games")
    expect(list.headers.get("Cache-Control")).toContain("no-store")
    expect(((await list.json()) as { games: unknown[] }).games).toContainEqual(
      expect.objectContaining({
        id: gameId,
        teacher: "teacher-a",
        playerCount: 0,
      }),
    )
    const detail = await request(`monitor/games/${gameId}`)
    expect(detail.status).toBe(200)
    expect(await detail.json()).toMatchObject({
      phase: "SHOW_ROOM",
      playerCount: 0,
      leaderboard: [],
    })
    expect((await request(`monitor/games/${gameId}`)).status).toBe(200)
    expect(fake.emitted.length).toBe(beforeEvents)
    expect(game.manager).toEqual(beforeManager)
    expect(game.players).toHaveLength(0)
    expect(
      getAccounts()
        .db.prepare(
          "SELECT COUNT(*) AS count FROM audit_events WHERE action='game.observe' AND resource_id=?",
        )
        .get(gameId)?.count,
    ).toBe(1)
    expect(
      (await request(`monitor/games/${gameId}`, { method: "POST" })).status,
    ).toBe(404)
    Registry.getInstance().removeGame(gameId)
    expect((await request(`monitor/games/${gameId}`)).status).toBe(404)
  })

  it("retries PIN collisions and stops after a bounded number of failures", () => {
    const generate = vi
      .fn()
      .mockReturnValueOnce("123456")
      .mockReturnValue("654321")
    expect(allocateInviteCode(generate, (code) => code === "123456")).toBe(
      "654321",
    )
    const alwaysSame = () =>
      allocateInviteCode(
        () => "123456",
        () => true,
      )
    expect(alwaysSame).toThrow("unused game PIN")
  })
})
