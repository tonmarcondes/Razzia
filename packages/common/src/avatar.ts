import { z } from "zod"

export const AVATAR_OPTIONS = {
  skin: [
    "light",
    "medium",
    "tan",
    "deep",
    "golden",
    "zombie",
    "sky",
    "purple",
    "robot",
  ],
  detail: [
    "none",
    "acne",
    "freckles",
    "darkCircles",
    "noseBandage",
    "cheekBandage",
    "blush",
  ],
  nose: ["normal", "large"],
  brows: ["fine", "thick", "unibrow", "angry", "slit"],
  eyes: ["normal", "sleepy", "surprised", "wink", "confused", "hearts"],
  glasses: ["none", "square", "round", "safety", "sun"],
  shadow: ["none", "blue", "pink", "purple"],
  mouth: [
    "smile",
    "smirk",
    "missingTooth",
    "dirtyTooth",
    "yawn",
    "surprised",
    "tongue",
    "gum",
    "pacifier",
    "zipper",
  ],
  lipstick: ["none", "red", "pink", "purple"],
  hair: [
    "bald",
    "balding",
    "short",
    "spiky",
    "curly",
    "afro",
    "sideFringe",
    "bun",
    "braids",
    "mohawk",
    "bob",
    "long",
  ],
  hairColor: [
    "black",
    "brown",
    "blond",
    "red",
    "grey",
    "neonBlue",
    "pink",
    "green",
  ],
  clothes: ["uniformNavy", "uniformGrey", "vest", "tshirt", "hoodie", "plaid"],
  clothesColor: [
    "navy",
    "grey",
    "red",
    "yellow",
    "green",
    "blue",
    "pink",
    "purple",
  ],
  badge: ["none", "badge"],
  hat: [
    "none",
    "cap",
    "beanie",
    "hardHat",
    "crown",
    "pilot",
    "chef",
    "balaclava",
    "nurse",
    "straw",
    "panamaWhite",
    "panamaBlack",
    "santa",
  ],
  headset: ["none", "head", "neck"],
  hand: [
    "none",
    "wrench",
    "screwdriver",
    "pliers",
    "flashlight",
    "multimeter",
    "checklist",
    "spanner",
    "coffee",
    "bottle",
    "plane",
    "controller",
    "book",
  ],
  neck: ["none", "gold", "stethoscope"],
  ears: ["normal", "large"],
  earrings: ["none", "studs", "hoops"],
} as const

export const avatarSchema = z
  .object({
    style: z.enum(["building-toy", "realistic"]).optional(),
    skin: z.enum(AVATAR_OPTIONS.skin),
    detail: z.enum(AVATAR_OPTIONS.detail),
    nose: z.enum(AVATAR_OPTIONS.nose).default("normal"),
    brows: z.enum(AVATAR_OPTIONS.brows),
    eyes: z.enum(AVATAR_OPTIONS.eyes),
    glasses: z.enum(AVATAR_OPTIONS.glasses),
    shadow: z.enum(AVATAR_OPTIONS.shadow),
    mouth: z.enum(AVATAR_OPTIONS.mouth),
    lipstick: z.enum(AVATAR_OPTIONS.lipstick),
    hair: z.enum(AVATAR_OPTIONS.hair),
    hairColor: z.enum(AVATAR_OPTIONS.hairColor),
    clothes: z.enum(AVATAR_OPTIONS.clothes),
    clothesColor: z.enum(AVATAR_OPTIONS.clothesColor),
    badge: z.enum(AVATAR_OPTIONS.badge),
    hat: z.enum(AVATAR_OPTIONS.hat),
    headset: z.enum(AVATAR_OPTIONS.headset),
    hand: z.enum(AVATAR_OPTIONS.hand),
    neck: z.enum(AVATAR_OPTIONS.neck),
    ears: z.enum(AVATAR_OPTIONS.ears),
    earrings: z.enum(AVATAR_OPTIONS.earrings),
  })
  .strict()

export type Avatar = z.infer<typeof avatarSchema>

export const randomAvatar = (style: Avatar["style"] = "realistic"): Avatar => {
  if (style === "realistic") {
    return randomRealisticAvatar()
  }

  const pick = <T>(items: readonly T[]): T =>
    items[Math.floor(Math.random() * items.length)]

  return {
    skin: pick(AVATAR_OPTIONS.skin),
    detail: pick(AVATAR_OPTIONS.detail),
    nose: pick(AVATAR_OPTIONS.nose),
    brows: pick(AVATAR_OPTIONS.brows),
    eyes: pick(AVATAR_OPTIONS.eyes),
    glasses: pick(AVATAR_OPTIONS.glasses),
    shadow: pick(AVATAR_OPTIONS.shadow),
    mouth: pick(AVATAR_OPTIONS.mouth),
    lipstick: pick(AVATAR_OPTIONS.lipstick),
    hair: pick(AVATAR_OPTIONS.hair),
    hairColor: pick(AVATAR_OPTIONS.hairColor),
    clothes: pick(AVATAR_OPTIONS.clothes),
    clothesColor: pick(AVATAR_OPTIONS.clothesColor),
    badge: pick(AVATAR_OPTIONS.badge),
    hat: pick(AVATAR_OPTIONS.hat),
    headset: pick(AVATAR_OPTIONS.headset),
    hand: pick(AVATAR_OPTIONS.hand),
    neck: pick(AVATAR_OPTIONS.neck),
    ears: pick(AVATAR_OPTIONS.ears),
    earrings: pick(AVATAR_OPTIONS.earrings),
  }
}

// New artwork is released only for options with validated independent layers.
// Historical building-toy selections retain the complete original catalog.
export const REALISTIC_AVATAR_OPTIONS = {
  skin: AVATAR_OPTIONS.skin,
  detail: AVATAR_OPTIONS.detail,
  nose: AVATAR_OPTIONS.nose,
  brows: AVATAR_OPTIONS.brows,
  eyes: AVATAR_OPTIONS.eyes,
  glasses: AVATAR_OPTIONS.glasses,
  shadow: AVATAR_OPTIONS.shadow,
  mouth: AVATAR_OPTIONS.mouth,
  lipstick: AVATAR_OPTIONS.lipstick,
  hair: AVATAR_OPTIONS.hair,
  hairColor: AVATAR_OPTIONS.hairColor,
  clothes: AVATAR_OPTIONS.clothes,
  clothesColor: AVATAR_OPTIONS.clothesColor,
  badge: AVATAR_OPTIONS.badge,
  hat: AVATAR_OPTIONS.hat,
  headset: AVATAR_OPTIONS.headset,
  hand: AVATAR_OPTIONS.hand,
  neck: AVATAR_OPTIONS.neck,
  ears: AVATAR_OPTIONS.ears,
  earrings: AVATAR_OPTIONS.earrings,
} as const satisfies {
  [K in keyof typeof AVATAR_OPTIONS]: ReadonlyArray<Avatar[K]>
}

export type RealisticAvatarModel = {
  [
    K in keyof typeof REALISTIC_AVATAR_OPTIONS
  ]: (typeof REALISTIC_AVATAR_OPTIONS)[K][number]
} & { style: "realistic" }

export const isRealisticAvatar = (
  avatar: Avatar,
): avatar is RealisticAvatarModel =>
  avatar.style === "realistic" &&
  realisticHairSupportsHat(avatar.hair, avatar.hat) &&
  Object.entries(REALISTIC_AVATAR_OPTIONS).every(([key, options]) =>
    (options as readonly string[]).includes(
      avatar[key as keyof typeof AVATAR_OPTIONS],
    ),
  )

export const randomRealisticAvatar = (): Avatar => {
  const selection = Object.fromEntries(
    Object.entries(REALISTIC_AVATAR_OPTIONS).map(([key, options]) => [
      key,
      options[Math.floor(Math.random() * options.length)],
    ]),
  )

  return normalizeRealisticHat(
    avatarSchema.parse({ ...selection, style: "realistic" }),
  )
}

export const toRealisticAvatar = (avatar: Avatar): Avatar => {
  const selection = Object.fromEntries(
    Object.entries(REALISTIC_AVATAR_OPTIONS).map(([key, options]) => {
      const value = avatar[key as keyof typeof AVATAR_OPTIONS]

      return [
        key,
        (options as readonly string[]).includes(value) ? value : options[0],
      ]
    }),
  )

  return normalizeRealisticHat(
    avatarSchema.parse({ ...selection, style: "realistic" }),
  )
}

export const realisticHairSupportsHat = (
  hair: Avatar["hair"],
  hat: Avatar["hat"],
): boolean =>
  hat === "none" ||
  hair === "bald" ||
  hair === "short" ||
  (hair === "long" && !["balaclava", "crown", "nurse"].includes(hat))

const normalizeRealisticHat = (avatar: Avatar): Avatar =>
  realisticHairSupportsHat(avatar.hair, avatar.hat)
    ? avatar
    : { ...avatar, hair: "bald" }
