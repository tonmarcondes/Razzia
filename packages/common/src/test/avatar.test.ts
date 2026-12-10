import { expect, test } from "vitest"
import { AVATAR_OPTIONS, avatarSchema, randomAvatar } from "../avatar"
import { gameSettingsValidator } from "../validators/game"

test("rejects arbitrary avatar payloads and permits every catalog option", () => {
  const avatar = randomAvatar()
  expect(avatarSchema.safeParse({ ...avatar, hat: "<script>" }).success).toBe(
    false,
  )
  expect(
    avatarSchema.safeParse({ ...avatar, image: "https://example.com" }).success,
  ).toBe(false)
  Object.entries(AVATAR_OPTIONS).forEach(([key, options]) => {
    options.forEach((value) => {
      expect(avatarSchema.safeParse({ ...avatar, [key]: value }).success).toBe(
        true,
      )
    })
  })
})
test("bounds the teacher's creation time without allowing an infinite window", () => {
  expect(
    gameSettingsValidator.safeParse({ avatars: { enabled: true, seconds: 10 } })
      .success,
  ).toBe(true)
  expect(
    gameSettingsValidator.safeParse({
      avatars: { enabled: true, seconds: 180 },
    }).success,
  ).toBe(true)
  for (const seconds of [0, 9, 181, Infinity, 30.5]) {
    expect(
      gameSettingsValidator.safeParse({ avatars: { enabled: true, seconds } })
        .success,
    ).toBe(false)
  }
})

test("loads existing avatars without a nose field and validates the new accessories", () => {
  const { nose: _nose, ...legacy } = randomAvatar()
  expect(avatarSchema.parse(legacy).nose).toBe("normal")
  for (const mouth of ["pacifier", "zipper"]) {
    expect(
      avatarSchema.parse({ ...legacy, nose: "large", mouth, hand: "bottle" }),
    ).toMatchObject({ nose: "large", mouth, hand: "bottle" })
  }
  expect(avatarSchema.safeParse({ ...legacy, nose: "unknown" }).success).toBe(
    false,
  )
})

test("keeps unversioned historical avatars and selects supported realistic defaults", async () => {
  const { isRealisticAvatar, toRealisticAvatar, realisticHairSupportsHat } =
    await import("../avatar")
  const classic = randomAvatar("building-toy")
  expect(avatarSchema.parse(classic).style).toBeUndefined()
  expect(isRealisticAvatar(classic)).toBe(false)
  for (let i = 0; i < 100; i += 1) {
    const avatar = randomAvatar()
    expect(avatar.style).toBe("realistic")
    expect(isRealisticAvatar(avatar)).toBe(true)
    expect(realisticHairSupportsHat(avatar.hair, avatar.hat)).toBe(true)
  }
  expect(
    toRealisticAvatar({ ...classic, hair: "bun", hat: "pilot" }),
  ).toMatchObject({ hair: "bald", hat: "pilot" })
  expect(
    avatarSchema.safeParse({ ...classic, style: "https://example.com/avatar" })
      .success,
  ).toBe(false)
  expect(
    isRealisticAvatar({
      ...toRealisticAvatar(classic),
      hair: "bun",
      hat: "pilot",
    }),
  ).toBe(false)
})
