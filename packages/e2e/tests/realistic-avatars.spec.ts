import type { Avatar } from "@razzia/common/avatar"
import { seedQuizz } from "@razzia/e2e/utils/editor"
import { expect, test } from "@razzia/e2e/utils/fixtures"
import { t } from "@razzia/e2e/utils/i18n"
import { createGame, startGame, next } from "@razzia/e2e/utils/manager"
import { answer } from "@razzia/e2e/utils/player"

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
    { hair: "long", clothes: "tshirt", hat: "santa", skin: "deep" },
    { hair: "short", clothes: "uniformNavy", hat: "pilot", skin: "tan" },
    { hair: "bald", clothes: "uniformGrey", hat: "chef", skin: "medium" },
    { hair: "curly", clothes: "vest", hat: "none", skin: "light" },
    { hair: "bun", clothes: "hoodie", hat: "none", skin: "sky" },
    { hair: "braids", clothes: "plaid", hat: "none", skin: "golden" },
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
        ["accessories", "hat", "none"],
        ["hair", "hair", variants[i].hair],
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
        await editor.screenshot({
          path: `test-results/realistic-mobile-${i}.png`,
        })
      }

      await editor
        .getByRole("button", { name: t("avatar:confirm"), exact: true })
        .click()
      await expect(player.getByText(t("game:waitingForPlayers"))).toBeVisible()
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
