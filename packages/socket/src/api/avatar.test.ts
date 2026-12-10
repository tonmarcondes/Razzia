import { afterEach, expect, test, vi } from "vitest"
import { z } from "zod"
import { avatarSchema, randomAvatar } from "@razzia/common/avatar"
import { SESSION_ROLES } from "@razzia/common/constants"
import { app } from "@razzia/socket/app"
import { mintToken, verifyJoinTicket } from "@razzia/socket/services/auth"
import Game from "@razzia/socket/services/game"
import Registry from "@razzia/socket/services/registry"
import { createFakeIo } from "@razzia/socket/test/fake-io"
import { createQuestion, createQuizz } from "@razzia/socket/test/fixtures"
const responseSchema = z.object({
  gameId: z.string(),
  ticket: z.string().nullable(),
  avatarSetup: z
    .object({
      deadline: z.number(),
      serverNow: z.number(),
      avatar: avatarSchema,
    })
    .nullable(),
})
const setup = async (enabled = true) => {
  const fake = createFakeIo(),
    game = new Game(fake.io, "manager", createQuizz([createQuestion()]))
  game.updateSettings({ avatars: { enabled, seconds: 10 } })
  Registry.getInstance().addGame(game)
  const { token } = await mintToken("avatar-player", SESSION_ROLES.PLAYER)
  const join = (extra: Record<string, unknown> = {}) =>
    app.request("/api/games/join", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        inviteCode: game.inviteCode,
        username: "Avatar student",
        ...extra,
      }),
    })

  return { fake, game, join }
}
afterEach(() => {
  Registry.getInstance().cleanup()
  vi.useRealTimers()
})
test("keeps a server deadline on repeated preparation and uses the original random avatar after expiry", async () => {
  vi.useFakeTimers()
  const { join } = await setup()
  const first = responseSchema.parse(await (await join()).json())
  expect(first.ticket).toBeNull()
  expect(first.avatarSetup).not.toBeNull()
  const deadline = first.avatarSetup?.deadline
  vi.setSystemTime(Date.now() + 5000)
  const repeated = responseSchema.parse(await (await join()).json())
  expect(repeated.avatarSetup?.deadline).toBe(deadline)
  vi.setSystemTime(Date.now() + 6000)
  const late = responseSchema.parse(
    await (
      await join({
        avatarReady: true,
        avatar: { ...randomAvatar(), hat: "pilot" },
      })
    ).json(),
  )
  expect(late.avatarSetup).toBeNull()

  if (!late.ticket) {
    throw new Error("Missing finalized ticket")
  }

  expect((await verifyJoinTicket(late.ticket)).avatar).toEqual(
    first.avatarSetup?.avatar,
  )
})
test("signs allowed selections into a join ticket and retains them in the player record", async () => {
  const { join, game, fake } = await setup()
  await join()
  const avatar = {
    ...randomAvatar(),
    hat: "santa" as const,
    eyes: "hearts" as const,
  }
  const result = responseSchema.parse(
    await (await join({ avatarReady: true, avatar })).json(),
  )

  if (!result.ticket) {
    throw new Error("Missing finalized ticket")
  }

  const claims = await verifyJoinTicket(result.ticket)
  expect(claims.avatar).toEqual(avatar)
  const socket = fake.createSocket("avatar-player")
  expect(game.join(socket, claims.username, claims.avatar)).toBeNull()
  expect(game.players[0].avatar).toEqual(avatar)
})
test("rejects unknown options and ignores avatars when the host disables the feature", async () => {
  const { join } = await setup(false)
  expect(
    (await join({ avatar: { ...randomAvatar(), hat: "javascript" } })).status,
  ).toBe(400)
  const result = responseSchema.parse(
    await (await join({ avatarReady: true, avatar: randomAvatar() })).json(),
  )

  if (!result.ticket) {
    throw new Error("Missing ticket")
  }

  expect((await verifyJoinTicket(result.ticket)).avatar).toBeUndefined()
})

const joinCapacityPlayer = async ({
  game,
  fake,
  classIndex,
  studentIndex,
}: {
  game: Game
  fake: ReturnType<typeof createFakeIo>
  classIndex: number
  studentIndex: number
}) => {
  const client = `synthetic-avatar-${classIndex}-${studentIndex}`
  const { token } = await mintToken(client, SESSION_ROLES.PLAYER)
  const request = (extra: Record<string, unknown> = {}) =>
    app.request("/api/games/join", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        inviteCode: game.inviteCode,
        username: `Student ${classIndex}-${studentIndex}`,
        ...extra,
      }),
    })
  const reserved = responseSchema.parse(await (await request()).json())
  expect(reserved.avatarSetup?.avatar.style).toBe("realistic")
  const avatar = randomAvatar()
  const ready = responseSchema.parse(
    await (await request({ avatarReady: true, avatar })).json(),
  )

  if (!ready.ticket) {
    throw Error("Missing capacity ticket")
  }

  const claims = await verifyJoinTicket(ready.ticket)
  expect(claims.gameId).toBe(game.gameId)
  expect(claims.avatar).toEqual(avatar)
  expect(
    game.join(fake.createSocket(client), claims.username, claims.avatar),
  ).toBeNull()
}

test("isolates realistic selections for ten classes of thirty participants", async () => {
  const classrooms = Array.from({ length: 10 }, (_, index) => {
    const fake = createFakeIo()
    const game = new Game(
      fake.io,
      `synthetic-host-${index}`,
      createQuizz([createQuestion()]),
    )
    game.updateSettings({ avatars: { enabled: true, seconds: 180 } })
    Registry.getInstance().addGame(game)

    return { fake, game }
  })
  await Promise.all(
    classrooms.flatMap(({ game, fake }, classIndex) =>
      Array.from({ length: 30 }, (_, studentIndex) =>
        joinCapacityPlayer({ game, fake, classIndex, studentIndex }),
      ),
    ),
  )
  for (const { game } of classrooms) {
    expect(game.players).toHaveLength(30)
    expect(
      game.players.every(
        (player) => avatarSchema.safeParse(player.avatar).success,
      ),
    ).toBe(true)
  }
}, 15000)
