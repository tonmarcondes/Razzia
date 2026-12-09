import type { Page } from "@playwright/test"
import { seedQuizz } from "@razzia/e2e/utils/editor"
import { expect, test } from "@razzia/e2e/utils/fixtures"
import { t } from "@razzia/e2e/utils/i18n"
import { createGame, startGame, next } from "@razzia/e2e/utils/manager"
import { answer, confirm, joinGame } from "@razzia/e2e/utils/player"

const sequential = <T>(
  items: T[],
  run: (item: T) => Promise<void>,
): Promise<void> =>
  items.reduce(
    (previous, item) => previous.then(() => run(item)),
    Promise.resolve(),
  )
const revealedNames = (nodes: Array<HTMLElement | SVGElement>) =>
  nodes.every((node) => getComputedStyle(node).opacity === "1")
const readableNumbers = (nodes: Array<HTMLElement | SVGElement>) =>
  nodes.every((node) => {
    const r = node.getBoundingClientRect()
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)

    return (
      r.height >= 18 &&
      r.width > 0 &&
      Boolean(hit) &&
      (node === hit || node.contains(hit))
    )
  })
const checkResponses = async (
  page: Page,
  question: string,
  expected: number[],
) => {
  const content = page
    .getByRole("heading", { name: question, exact: true })
    .locator("..")
  const counts = content.getByText(/^\d+$/u)
  await expect(counts).toHaveText(expected.map(String))
  await counts.first().scrollIntoViewIfNeeded()
  await expect.poll(() => counts.evaluateAll(readableNumbers)).toBe(true)
}

interface Scenario {
  name: string
  type: "single" | "multi"
  counts: number[]
}
const submitVotes = async (players: Page[], scenario: Scenario) => {
  await Promise.all(
    players.map(async (p, i) => {
      let choice = 0

      if (scenario.name === "Minority and zero votes" && i >= 4) {
        choice = i - 3
      }

      await answer(p, ["Answer A", "Answer B", "Answer C", "Answer D"][choice])

      if (scenario.type === "multi") {
        if (i === 0) {
          await answer(p, "Answer B")
        }

        await confirm(p)
      }
    }),
  )
}
const checkViewports = async (manager: Page, scenario: Scenario) => {
  await sequential(
    [
      { width: 1280, height: 720 },
      { width: 1024, height: 600 },
      { width: 390, height: 720 },
      { width: 720, height: 390 },
    ],
    async (viewport) => {
      await manager.setViewportSize(viewport)
      await checkResponses(manager, scenario.name, scenario.counts)
      await expect
        .poll(() =>
          manager.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
          ),
        )
        .toBe(true)
      await manager.screenshot({
        path: `test-results/teacher-responses-${scenario.name.replaceAll(" ", "-")}-${viewport.width}.png`,
        fullPage: true,
      })
    },
  )
}

test("shows all vote totals after every question, including zero and minority answers", async ({
  page: manager,
  newPage,
}) => {
  const subject = `Teacher responses ${Date.now()}`
  const labels = ["Answer A", "Answer B", "Answer C", "Answer D"]
  const scenarios = [
    {
      name: "Minority and zero votes",
      type: "single" as const,
      counts: [4, 1, 1, 0],
    },
    {
      name: "All votes on one answer",
      type: "single" as const,
      counts: [6, 0, 0, 0],
    },
    { name: "Multiple answers", type: "multi" as const, counts: [6, 1, 0, 0] },
    { name: "No votes", type: "single" as const, counts: [0, 0, 0, 0] },
  ]
  seedQuizz(subject, {
    questions: scenarios.map((s) => ({
      type: s.type,
      question: s.name,
      answers: labels,
      solutions: s.type === "multi" ? [0, 1] : [0],
      ...(s.type === "multi"
        ? { options: { scoringMode: "strict" as const } }
        : {}),
      cooldown: 3,
      time: -1,
      note: "Review the distribution before continuing.",
    })),
  })
  const pin = await createGame(manager, subject)
  const players = await Promise.all(Array.from({ length: 6 }, () => newPage()))
  await Promise.all(players.map((p, i) => joinGame(p, pin, `Student ${i + 1}`)))
  await startGame(manager)
  await sequential(scenarios, async (scenario) => {
    await expect(
      players[0].getByRole("button", { name: "A Answer A", exact: true }),
    ).toBeVisible()

    if (scenario.name === "No votes") {
      await manager
        .getByRole("button", { name: t("common:skip"), exact: true })
        .click()
    } else {
      await submitVotes(players, scenario)
    }

    await expect(
      manager.getByRole("button", { name: t("common:next"), exact: true }),
    ).toBeVisible()
    await Promise.all(
      scenario.counts.map(async (votes, index) => {
        const option = manager.getByRole("button", {
          name: new RegExp(`^${"ABCD"[index]} Answer `, "u"),
        })
        await expect(
          option.getByText(String(votes), { exact: true }),
        ).toBeVisible()
      }),
    )
    await checkViewports(manager, scenario)
    await manager.setViewportSize({ width: 1280, height: 720 })
    await next(manager)

    if (scenario.name !== "No votes") {
      const ranking = manager.getByRole("region", {
        name: t("game:leaderboard"),
        exact: true,
      })
      await expect(ranking.getByRole("listitem")).toHaveCount(5)
      await manager.screenshot({
        path: `test-results/teacher-ranking-${scenario.name.replaceAll(" ", "-")}.png`,
        fullPage: true,
      })
      await next(manager)
    }
  })
  await expect(
    manager.getByRole("heading", { name: subject, exact: true }),
  ).toBeVisible()
  const winners = manager.getByText(/^Student [1-6]$/u)
  await expect(winners).toHaveCount(3)
  await expect.poll(() => winners.evaluateAll(revealedNames)).toBe(true)

  const medals = manager.getByText(/^[123]$/u)
  await expect.poll(() => medals.evaluateAll(readableNumbers)).toBe(true)
  await manager.screenshot({
    path: "test-results/teacher-final-podium.png",
    fullPage: true,
  })
})

for (const answersCount of [2, 3]) {
  test(`shows vote totals for a survey with ${answersCount} alternatives`, async ({
    page: manager,
    newPage,
  }) => {
    const subject = `Survey responses ${answersCount} ${Date.now()}`
    const question = "Preferred training topic"
    const labels = ["Topic A", "Topic B", "Topic C"].slice(0, answersCount)
    seedQuizz(subject, {
      gameMode: "survey",
      questions: [
        {
          type: "single",
          question,
          answers: labels,
          solutions: [],
          cooldown: 3,
          time: -1,
        },
      ],
    })
    const pin = await createGame(manager, subject)
    const players = await Promise.all(
      Array.from({ length: 3 }, () => newPage()),
    )
    await sequential(
      players.map((player, index) => ({ player, index })),
      async ({ player, index }) => {
        await joinGame(player, pin, `Survey student ${index + 1}`)
      },
    )
    await Promise.all(
      players.map(async (_player, i) => {
        await expect(
          manager.getByText(`Survey student ${i + 1}`, { exact: true }),
        ).toBeVisible()
      }),
    )
    await expect(manager.getByText("3", { exact: true })).toBeVisible()
    await startGame(manager)
    await Promise.all(players.map((p, i) => answer(p, labels[i === 2 ? 1 : 0])))
    await expect(
      manager.getByRole("button", { name: t("common:next"), exact: true }),
    ).toBeVisible()
    await checkViewports(manager, {
      name: question,
      type: "single",
      counts: answersCount === 2 ? [2, 1] : [2, 1, 0],
    })
    await next(manager)
    await expect(
      manager.getByText(t("game:summary.title"), { exact: true }),
    ).toBeVisible()
  })
}
