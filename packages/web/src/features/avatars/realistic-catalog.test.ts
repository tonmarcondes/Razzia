import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { expect, test } from "vitest"
import { REALISTIC_AVATAR_OPTIONS } from "@razzia/common/avatar"
import catalog from "./realistic-catalog.json"

const urls = (value: unknown): string[] => {
  if (typeof value === "string") {
    return value.startsWith("/avatars/") ? [value] : []
  }

  if (!value || typeof value !== "object") {
    return []
  }

  return Object.values(value).flatMap(urls)
}

test("ships every realistic selection as a local immutable WebP asset", () => {
  expect(Object.keys(catalog.blackEyes).sort()).toEqual(
    [...REALISTIC_AVATAR_OPTIONS.eyes].sort(),
  )
  for (const layers of Object.values(catalog.blackEyes)) {
    expect(layers).toHaveLength(1)
  }
  for (const [field, variants] of Object.entries(catalog.face)) {
    const options = REALISTIC_AVATAR_OPTIONS[field as keyof typeof catalog.face]
    expect(Object.keys(variants).sort()).toEqual([...options].sort())
    for (const skins of Object.values(variants)) {
      expect(Object.keys(skins).sort()).toEqual(
        [...REALISTIC_AVATAR_OPTIONS.skin].sort(),
      )
    }
  }
  expect(Object.keys(catalog.shadow).sort()).toEqual(
    [...REALISTIC_AVATAR_OPTIONS.shadow].sort(),
  )
  expect(Object.keys(catalog.lipstick).sort()).toEqual(
    [...REALISTIC_AVATAR_OPTIONS.mouth].sort(),
  )
  for (const colors of Object.values(catalog.lipstick)) {
    expect(Object.keys(colors).sort()).toEqual(
      [...REALISTIC_AVATAR_OPTIONS.lipstick].sort(),
    )
  }
  for (const mouth of ["pacifier", "zipper", "gum"] as const) {
    expect(Object.values(catalog.lipstick[mouth]).flat()).toHaveLength(0)
  }
  expect(Object.keys(catalog.hairColors).sort()).toEqual(
    [...REALISTIC_AVATAR_OPTIONS.hair].sort(),
  )
  for (const colors of Object.values(catalog.hairColors)) {
    expect(Object.keys(colors).sort()).toEqual(
      [...REALISTIC_AVATAR_OPTIONS.hairColor].sort(),
    )
  }
  for (const colors of Object.values(catalog.clothesColors)) {
    expect(Object.keys(colors).sort()).toEqual(
      [...REALISTIC_AVATAR_OPTIONS.clothesColor].sort(),
    )
    expect(new Set(Object.values(colors).map((layer) => layer.src)).size).toBe(
      8,
    )
  }
  expect(Object.keys(catalog.hair).sort()).toEqual(
    [...REALISTIC_AVATAR_OPTIONS.hair].sort(),
  )
  expect(Object.keys(catalog.hats).sort()).toEqual(
    [...REALISTIC_AVATAR_OPTIONS.hat].sort(),
  )
  expect(Object.keys(catalog.hand).sort()).toEqual(
    [...REALISTIC_AVATAR_OPTIONS.hand].sort(),
  )
  expect(Object.keys(catalog.skin).sort()).toEqual(
    [...REALISTIC_AVATAR_OPTIONS.skin].sort(),
  )
  for (const [group, items] of Object.entries(catalog.accessories)) {
    expect(Object.keys(items).sort()).toEqual(
      [
        ...REALISTIC_AVATAR_OPTIONS[
          group as keyof typeof REALISTIC_AVATAR_OPTIONS
        ],
      ].sort(),
    )
  }
  for (const src of new Set(urls(catalog))) {
    expect(src).toMatch(/^\/avatars\/realistic-v1\/[a-f0-9]{16}\.webp$/u)
    const file = readFileSync(
      fileURLToPath(new URL(`../../../public${src}`, import.meta.url)),
    )
    expect(file.toString("ascii", 0, 4)).toBe("RIFF")
    expect(file.toString("ascii", 8, 12)).toBe("WEBP")
  }
})
