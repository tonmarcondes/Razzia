import type { Page } from "@playwright/test"
import type { Avatar } from "@razzia/common/avatar"
import { seedQuizz } from "@razzia/e2e/utils/editor"
import { expect, test } from "@razzia/e2e/utils/fixtures"
import { t } from "@razzia/e2e/utils/i18n"
import { createGame, startGame, next } from "@razzia/e2e/utils/manager"
import { answer } from "@razzia/e2e/utils/player"

const checkLargeWaitingAvatar = async (page: Page) => {
  await [
    { width: 320, height: 568 },
    { width: 390, height: 720 },
    { width: 720, height: 390 },
  ].reduce(async (previous, viewport) => {
    await previous
    await page.setViewportSize(viewport)
    const avatar = page.getByRole("img", { name: "Avatar", exact: true })
    await expect(avatar).toBeInViewport()
    const box = await avatar.boundingBox()
    expect(box?.width).toBeGreaterThanOrEqual(
      Math.min(viewport.width * 0.8, viewport.height * 0.5, 440),
    )
    expect(box?.y).toBeGreaterThanOrEqual(0)
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(
      viewport.height,
    )
    await expect(page.getByText(t("game:waitingForPlayers"))).toBeInViewport()
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true)
    await page.screenshot({
      path: `test-results/large-waiting-avatar-${viewport.width}.png`,
      fullPage: true,
    })
  }, Promise.resolve())
  await page.setViewportSize({ width: 390, height: 720 })
}

const decodeAvatarImages = async () => {
  await Promise.all(
    Array.from(document.querySelectorAll("image"), async (node) => {
      const image = new Image()
      image.src = node.getAttribute("href") ?? ""
      await image.decode()
    }),
  )
}

const podiumRevealed = (nodes: Array<HTMLElement | SVGElement>) =>
  nodes.every(
    (node) =>
      node.parentElement &&
      getComputedStyle(node.parentElement).opacity === "1",
  )

const revealAnimationsComplete = () =>
  document
    .getAnimations()
    .every(
      (animation) =>
        !(animation instanceof CSSAnimation) ||
        animation.animationName !== "spotlightAnim" ||
        animation.playState === "finished",
    )

test("synchronizes an avatar ticket delivered after the question starts", async ({
  page: manager,
  newPage,
}) => {
  const subject = `Delayed avatar ${Date.now()}`
  seedQuizz(subject, {
    questions: [
      {
        type: "single",
        question: "Choose yes",
        answers: ["Yes", "No"],
        solutions: [0],
        cooldown: 3,
        time: -1,
      },
    ],
  })
  const pin = await createGame(manager, subject)
  await manager.getByRole("button", { name: t("game:settings.title") }).click()
  const settings = manager.getByRole("dialog")
  await settings.getByRole("switch", { name: t("avatar:enabled") }).click()
  await settings.getByLabel(t("avatar:seconds")).fill("180")
  await settings
    .getByRole("button", { name: t("common:save"), exact: true })
    .click()
  const early = await newPage()
  await early.goto(`/?pin=${pin}`)
  await early
    .getByPlaceholder(t("game:usernamePlaceholder"))
    .fill("Early avatar")
  await early
    .getByRole("button", { name: t("common:submit"), exact: true })
    .click()
  await early
    .getByRole("button", { name: t("avatar:confirm"), exact: true })
    .click()
  await expect(manager.getByText("Early avatar", { exact: true })).toBeVisible()
  const late = await newPage()
  const gate = Promise.withResolvers<undefined>()
  const ticketIssued = Promise.withResolvers<undefined>()
  await late.route("**/api/games/join", async (route) => {
    const body = route.request().postDataJSON() as { avatarReady?: boolean }

    if (!body.avatarReady) {
      await route.continue()

      return
    }

    const response = await route.fetch()
    ticketIssued.resolve(undefined)
    await gate.promise
    await route.fulfill({ response })
  })
  await late.goto(`/?pin=${pin}`)
  await late
    .getByPlaceholder(t("game:usernamePlaceholder"))
    .fill("Delayed avatar")
  await late
    .getByRole("button", { name: t("common:submit"), exact: true })
    .click()
  const confirming = late
    .getByRole("button", { name: t("avatar:confirm"), exact: true })
    .click()

  try {
    await ticketIssued.promise
    await startGame(manager)
    await expect(
      early.getByRole("button", { name: "A Yes", exact: true }),
    ).toBeVisible()
    gate.resolve(undefined)
    await confirming
    await expect(
      late.getByRole("button", { name: "A Yes", exact: true }),
    ).toBeVisible()
    await answer(late, "Yes")
    await answer(early, "Yes")
    await next(manager)
    await expect(manager.getByText(subject, { exact: true })).toBeVisible()
    await expect(
      manager.getByText("Delayed avatar", { exact: true }),
    ).toBeVisible()
  } finally {
    gate.resolve(undefined)
  }
})

test("customizes realistic avatars for six mobile students and retains their selections", async ({
  page: manager,
  newPage,
}) => {
  const subject = `Realistic class ${Date.now()}`
  seedQuizz(subject, {
    questions: [
      {
        type: "single",
        question: "Choose yes",
        answers: ["Yes", "No"],
        solutions: [0],
        cooldown: 3,
        time: -1,
      },
    ],
  })
  const pin = await createGame(manager, subject)
  await manager.getByRole("button", { name: t("game:settings.title") }).click()
  const settings = manager.getByRole("dialog")
  await settings.getByRole("switch", { name: t("avatar:enabled") }).click()
  await settings.getByLabel(t("avatar:seconds")).fill("180")
  await settings
    .getByRole("button", { name: t("common:save"), exact: true })
    .click()
  const variants = [
    {
      hair: "long",
      hairColor: "pink",
      clothes: "tshirt",
      hat: "santa",
      skin: "deep",
      eyes: "hearts",
      brows: "thick",
      mouth: "missingTooth",
      lipstick: "purple",
      shadow: "blue",
      nose: "normal",
      ears: "normal",
    },
    {
      hair: "short",
      hairColor: "neonBlue",
      clothes: "uniformNavy",
      hat: "pilot",
      skin: "tan",
      eyes: "wink",
      brows: "angry",
      mouth: "tongue",
      lipstick: "pink",
      shadow: "none",
      nose: "large",
      ears: "large",
    },
    {
      hair: "bald",
      hairColor: "brown",
      clothes: "uniformGrey",
      hat: "chef",
      skin: "medium",
      eyes: "sleepy",
      brows: "fine",
      mouth: "yawn",
      lipstick: "none",
      shadow: "pink",
      nose: "normal",
      ears: "large",
    },
    {
      hair: "curly",
      hairColor: "blond",
      clothes: "vest",
      hat: "none",
      skin: "light",
      eyes: "surprised",
      brows: "slit",
      mouth: "surprised",
      lipstick: "none",
      shadow: "purple",
      nose: "normal",
      ears: "normal",
    },
    {
      hair: "bun",
      hairColor: "black",
      clothes: "hoodie",
      hat: "none",
      skin: "sky",
      eyes: "confused",
      brows: "unibrow",
      mouth: "dirtyTooth",
      lipstick: "red",
      shadow: "none",
      nose: "normal",
      ears: "normal",
    },
    {
      hair: "braids",
      hairColor: "red",
      clothes: "plaid",
      hat: "none",
      skin: "golden",
      eyes: "normal",
      brows: "fine",
      mouth: "zipper",
      lipstick: "red",
      shadow: "none",
      nose: "normal",
      ears: "normal",
    },
  ] as const
  const players = await Promise.all(
    variants.map(() =>
      newPage({
        viewport: { width: 390, height: 720 },
        hasTouch: true,
        isMobile: true,
      }),
    ),
  )
  await Promise.all(
    players.map(async (player, i) => {
      await player.goto(`/?pin=${pin}`)
      await player
        .getByPlaceholder(t("game:usernamePlaceholder"))
        .fill(`Realistic ${i + 1}`)
      await player
        .getByRole("button", { name: t("common:submit"), exact: true })
        .click()
      const editor = player.getByRole("region", { name: t("avatar:title") })
      await expect(
        editor.getByLabel(t("avatar:style"), { exact: true }),
      ).toHaveValue("realistic")
      await [
        ["base", "skin", variants[i].skin],
        ["base", "nose", variants[i].nose],
        ["base", "ears", variants[i].ears],
        ["accessories", "hat", "none"],
        ["hair", "hair", variants[i].hair],
        ["hair", "hairColor", variants[i].hairColor],
        ["brows", "brows", variants[i].brows],
        ["eyes", "eyes", variants[i].eyes],
        ["mouth", "mouth", variants[i].mouth],
        ["mouth", "lipstick", variants[i].lipstick],
        ["eyes", "shadow", variants[i].shadow],
        ["detail", "detail", "none"],
        ["clothes", "clothes", variants[i].clothes],
        ["accessories", "hat", variants[i].hat],
        ["eyes", "glasses", "round"],
        ["accessories", "neck", i % 2 ? "gold" : "stethoscope"],
        ["accessories", "earrings", i % 2 ? "hoops" : "studs"],
        ["accessories", "headset", i % 2 ? "neck" : "none"],
        [
          "accessories",
          "hand",
          ["coffee", "bottle", "multimeter", "book", "plane", "controller"][i],
        ],
      ].reduce(async (previous, [category, field, value]) => {
        await previous
        await editor
          .getByRole("button", {
            name: t(`avatar:categories.${category}`),
            exact: true,
          })
          .click()
        await editor
          .getByLabel(t(`avatar:fields.${field}`), { exact: true })
          .selectOption(value)
      }, Promise.resolve())
      await editor
        .getByRole("button", {
          name: t("avatar:categories.clothes"),
          exact: true,
        })
        .click()
      const color = editor.getByLabel(t("avatar:fields.clothesColor"), {
        exact: true,
      })

      if (["tshirt", "hoodie"].includes(variants[i].clothes)) {
        await color.selectOption(i === 0 ? "pink" : "red")
      } else {
        await expect(color).toHaveCount(0)
      }

      await expect(editor.getByRole("img")).toHaveAttribute(
        "data-avatar-style",
        "realistic",
      )
      await player.reload()
      await expect(editor.getByRole("img")).toHaveAttribute(
        "data-avatar-style",
        "realistic",
      )

      if (i === 0 || i === 4) {
        const preview = await editor.getByRole("img").boundingBox()
        expect(preview?.width).toBeGreaterThanOrEqual(250)
        await player.evaluate(decodeAvatarImages)
        await editor.screenshot({
          path: `test-results/realistic-mobile-${i}.png`,
        })
        const markup = await editor.getByRole("img").evaluate((node) => {
          const copy = node.cloneNode(true) as SVGElement
          copy.setAttribute("width", "512")
          copy.setAttribute("height", "512")

          return copy.outerHTML
        })
        const proof = await newPage({ viewport: { width: 530, height: 530 } })
        await proof.setContent(
          `<base href="${new URL("/", player.url()).href}">${markup}`,
        )
        await proof.evaluate(decodeAvatarImages)
        await proof.screenshot({
          path: `test-results/realistic-detail-${i}.png`,
        })
        await proof.close()
      }

      await editor
        .getByRole("button", { name: t("avatar:confirm"), exact: true })
        .click()
      await expect(player.getByText(t("game:waitingForPlayers"))).toBeVisible()

      if (i === 0) {
        await checkLargeWaitingAvatar(player)
      }
    }),
  )
  const avatars = manager.getByRole("img", { name: "Avatar", exact: true })
  await expect(avatars).toHaveCount(6)
  await Promise.all(
    Array.from({ length: 6 }, (_, i) =>
      expect(avatars.nth(i)).toHaveAttribute("data-avatar-style", "realistic"),
    ),
  )
  await manager.evaluate(async () => {
    await Promise.all(
      Array.from(
        document.querySelectorAll('svg[data-avatar-style="realistic"] image'),
      ).map(
        (node) =>
          new Promise<void>((resolve, reject) => {
            const image = new Image()
            image.onload = () => resolve()
            image.onerror = () => reject(Error("Avatar asset failed"))
            image.src = (node as SVGImageElement).href.baseVal
          }),
      ),
    )
  })
  await expect(manager.getByText("6", { exact: true })).toBeVisible()
  await manager.screenshot({
    path: "test-results/realistic-six-player-lobby.png",
    fullPage: true,
  })
  await startGame(manager)
  await Promise.all(players.map((player) => answer(player, "Yes")))
  await next(manager)
  await expect(manager.getByText(subject, { exact: true })).toBeVisible()
  await expect(avatars).toHaveCount(3)
  await expect.poll(() => avatars.evaluateAll(podiumRevealed)).toBe(true)
  await Promise.all(
    [0, 1, 2].map((i) => expect(avatars.nth(i)).toBeInViewport()),
  )
  await expect.poll(() => manager.evaluate(revealAnimationsComplete)).toBe(true)
  await manager.screenshot({
    path: "test-results/realistic-podium.png",
    fullPage: true,
  })
  const reports = await manager.evaluate(async () => {
    const headers = { Authorization: `Bearer ${localStorage.getItem("token")}` }
    const list = (await (await fetch("/api/results", { headers })).json()) as {
      results: Array<{ id: string }>
    }

    return Promise.all(
      list.results.map(
        async (r) =>
          (await (await fetch(`/api/results/${r.id}`, { headers })).json()) as {
            subject: string
            players: Array<{ username: string; avatar: Avatar }>
          },
      ),
    )
  })
  const report = reports.find((r) => r.subject === subject)
  for (const [i, variant] of variants.entries()) {
    expect(
      report?.players.find((p) => p.username === `Realistic ${i + 1}`)?.avatar,
    ).toMatchObject({ ...variant, style: "realistic", glasses: "round" })

    if (["tshirt", "hoodie"].includes(variant.clothes)) {
      expect(
        report?.players.find((p) => p.username === `Realistic ${i + 1}`)?.avatar
          .clothesColor,
      ).toBe(i === 0 ? "pink" : "red")
    }
  }
})
