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
