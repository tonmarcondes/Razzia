import fs from "fs"
import {
  openQuizzTab,
  quizzRow,
  seedQuizz,
  readQuizz,
} from "@razzia/e2e/utils/editor"
import { expect, test } from "@razzia/e2e/utils/fixtures"
import { t } from "@razzia/e2e/utils/i18n"

test("exports a quiz and imports it only after review", async ({ page }) => {
  const subject = `Spreadsheet ${Date.now()}`
  seedQuizz(subject)
  await openQuizzTab(page)
  await quizzRow(page, subject)
    .getByTitle(t("manager:spreadsheet.export"))
    .click()
  const review = page.getByRole("region", {
    name: t("manager:spreadsheet.review"),
  })
  await expect(review).toBeVisible()
  const download = page.waitForEvent("download")
  await review
    .getByRole("button", { name: t("manager:spreadsheet.confirm") })
    .click()
  const file = await download
  const path = await file.path()
  expect(path).toBeTruthy()
  const name = `Imported ${Date.now()}`
  await page
    .getByLabel(t("manager:spreadsheet.import"), { exact: true })
    .setInputFiles({
      name: `${name}.xlsx`,
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: fs.readFileSync(path),
    })
  await expect(review).toBeVisible()
  expect(readQuizz(name)).toBeUndefined()
  await review
    .getByRole("button", { name: t("manager:spreadsheet.confirm") })
    .click()
  await expect(page.getByText(t("quizz:quizzSaved"))).toBeVisible()
  expect(readQuizz(name)?.questions[0].answers).toEqual(["Yes", "No"])
})

test("blocks unsupported export without a download", async ({ page }) => {
  const subject = `Unsupported ${Date.now()}`
  seedQuizz(subject, { gameMode: "survey" })
  await openQuizzTab(page)
  await quizzRow(page, subject)
    .getByTitle(t("manager:spreadsheet.export"))
    .click()
  const review = page.getByRole("region", {
    name: t("manager:spreadsheet.review"),
  })
  await expect(
    review.getByText(t("manager:spreadsheet.issues.mode"), { exact: false }),
  ).toBeVisible()
  await expect(
    review.getByRole("button", { name: t("manager:spreadsheet.confirm") }),
  ).toBeDisabled()
})

for (const width of [390, 1280]) {
  test(`keeps quiz creation and Kahoot import on one row at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await openQuizzTab(page)
    const create = page.getByRole("button", {
      name: t("manager:quizz.create"),
      exact: true,
    })
    const importKahoot = page.getByTitle(t("manager:spreadsheet.import"), {
      exact: true,
    })
    await expect(create).toBeVisible()
    await expect(importKahoot).toBeVisible()
    const createBox = await create.boundingBox()
    const importBox = await importKahoot.boundingBox()
    expect(createBox).not.toBeNull()
    expect(importBox).not.toBeNull()

    if (!createBox || !importBox) {
      throw new Error("Quiz actions have no visible bounds")
    }

    expect(Math.abs(createBox.y - importBox.y)).toBeLessThan(2)
    expect(createBox.x + createBox.width).toBeLessThan(importBox.x)
    expect(importBox.x + importBox.width).toBeLessThanOrEqual(width)
    await page.screenshot({ path: `test-results/quiz-actions-${width}.png` })
  })
}

test("imports an unnumbered A–G question template after compatibility review", async ({
  page,
}) => {
  const name = `Unnumbered ${Date.now()}`
  await openQuizzTab(page)
  await page
    .getByLabel(t("manager:spreadsheet.import"), { exact: true })
    .setInputFiles({
      name: `${name}.xlsx`,
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: fs.readFileSync(
        new URL("../fixtures/spreadsheets/unnumbered.xlsx", import.meta.url),
      ),
    })
  const review = page.getByRole("region", {
    name: t("manager:spreadsheet.review"),
  })
  await expect(review).toBeVisible()
  await expect(
    review.getByText(
      t("manager:spreadsheet.summary", { subject: name, count: 2 }),
    ),
  ).toBeVisible()
  expect(readQuizz(name)).toBeUndefined()
  await review
    .getByRole("button", { name: t("manager:spreadsheet.confirm") })
    .click()
  await expect(page.getByText(t("quizz:quizzSaved"))).toBeVisible()
  expect(readQuizz(name)?.questions).toMatchObject([
    {
      question: "Qual é a unidade de resistência?",
      answers: ["Volt", "Ohm (Ω)", "Ampère", "Watt"],
      solutions: [1],
      time: 20,
    },
    {
      question: "Quais alternativas?",
      answers: ["Ação", "Não", "Sim", "Outra"],
      solutions: [0, 2],
      time: 30,
    },
  ])
})

for (const viewport of [
  { width: 390, height: 640 },
  { width: 720, height: 390 },
  { width: 1280, height: 720 },
]) {
  test(`keeps spreadsheet errors and actions accessible at ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    const subject = `Review ${"W".repeat(160)} ${Date.now()}`
    seedQuizz(subject, {
      questions: Array.from({ length: 100 }, () => ({
        type: "single",
        question: "Q".repeat(121),
        answers: ["Yes", "No"],
        solutions: [0],
        cooldown: 3,
        time: 15,
      })),
    })
    await openQuizzTab(page)
    await page.addStyleTag({ content: "html { font-size: 20px; }" })
    await quizzRow(page, subject)
      .getByTitle(t("manager:spreadsheet.export"))
      .click()
    const review = page.getByRole("region", {
      name: t("manager:spreadsheet.review"),
    })
    await expect(review.getByRole("alert")).toContainText(
      t("manager:spreadsheet.blocked", { count: 200 }),
    )
    const confirm = review.getByRole("button", {
      name: t("manager:spreadsheet.confirm"),
    })
    const cancel = review.getByRole("button", {
      name: t("common:cancel"),
      exact: true,
    })
    await expect(confirm).toBeDisabled()
    await expect(confirm).toBeInViewport()
    await expect(cancel).toBeInViewport()
    await expect
      .poll(() =>
        review.evaluate((node) => node.scrollWidth <= node.clientWidth),
      )
      .toBe(true)
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      )
      .toBe(true)
    await review
      .getByText(t("manager:spreadsheet.issues.time"), { exact: false })
      .last()
      .scrollIntoViewIfNeeded()
    await expect(
      review
        .getByText(t("manager:spreadsheet.issues.time"), { exact: false })
        .last(),
    ).toBeInViewport()
    await expect(confirm).toBeInViewport()
    await expect(cancel).toBeInViewport()
    await page.screenshot({
      path: `test-results/spreadsheet-review-${viewport.width}.png`,
      fullPage: true,
    })
    await cancel.click()
    await expect(review).toHaveCount(0)
  })
}

test("explains blocked spreadsheet imports and allows a corrected file to be selected", async ({
  page,
}) => {
  const subject = `Corrected import ${Date.now()}`
  await openQuizzTab(page)
  const input = page.getByLabel(t("manager:spreadsheet.import"), {
    exact: true,
  })
  await input.setInputFiles({
    name: `${subject}.xlsx`,
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: fs.readFileSync(
      new URL("../fixtures/spreadsheets/invalid-time.xlsx", import.meta.url),
    ),
  })
  const review = page.getByRole("region", {
    name: t("manager:spreadsheet.review"),
  })
  await expect(review.getByRole("alert")).toHaveText(
    t("manager:spreadsheet.blocked", { count: 1 }),
  )
  await expect(
    review.getByText(t("manager:spreadsheet.issues.time"), { exact: false }),
  ).toBeVisible()
  await expect(
    review.getByRole("button", { name: t("manager:spreadsheet.confirm") }),
  ).toBeDisabled()
  expect(readQuizz(subject)).toBeUndefined()
  await review
    .getByRole("button", { name: t("common:cancel"), exact: true })
    .click()
  await input.setInputFiles({
    name: `${subject}.xlsx`,
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: fs.readFileSync(
      new URL("../fixtures/spreadsheets/unnumbered.xlsx", import.meta.url),
    ),
  })
  await expect(review.getByRole("status")).toHaveText(
    t("manager:spreadsheet.ready"),
  )
  await review
    .getByRole("button", { name: t("manager:spreadsheet.confirm") })
    .click()
  await expect(page.getByText(t("quizz:quizzSaved"))).toBeVisible()
  expect(readQuizz(subject)?.questions).toHaveLength(2)
})

for (const invalid of [
  { key: "fileSize", buffer: Buffer.alloc(1024 * 1024 + 1) },
  { key: "fileRead", buffer: Buffer.from("not an XLSX file") },
]) {
  test(`explains ${invalid.key} import failures in the review dialog`, async ({
    page,
  }) => {
    await openQuizzTab(page)
    await page
      .getByLabel(t("manager:spreadsheet.import"), { exact: true })
      .setInputFiles({
        name: "Invalid.xlsx",
        mimeType:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        buffer: invalid.buffer,
      })
    const review = page.getByRole("region", {
      name: t("manager:spreadsheet.review"),
    })
    await expect(
      page.getByRole("dialog", { name: t("manager:spreadsheet.review") }),
    ).toBeVisible()
    await expect(
      review.getByText(t(`manager:spreadsheet.issues.${invalid.key}`), {
        exact: false,
      }),
    ).toBeVisible()
    await expect(
      review.getByRole("button", { name: t("manager:spreadsheet.confirm") }),
    ).toBeDisabled()
    await review
      .getByRole("button", { name: t("common:cancel"), exact: true })
      .click()
    await expect(review).toHaveCount(0)
  })
}

test("shows the server rejection reason when saving a spreadsheet import fails", async ({
  page,
}) => {
  const subject = `Rejected import ${Date.now()}`
  await openQuizzTab(page)
  await page.route("**/api/quizz", async (route) => {
    if (route.request().method() === "POST") {
      await route.fulfill({
        status: 413,
        json: { error: "errors:quizz.tooLarge" },
      })
    } else {
      await route.continue()
    }
  })
  await page
    .getByLabel(t("manager:spreadsheet.import"), { exact: true })
    .setInputFiles({
      name: `${subject}.xlsx`,
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: fs.readFileSync(
        new URL("../fixtures/spreadsheets/unnumbered.xlsx", import.meta.url),
      ),
    })
  const review = page.getByRole("region", {
    name: t("manager:spreadsheet.review"),
  })
  await review
    .getByRole("button", { name: t("manager:spreadsheet.confirm") })
    .click()
  await expect(review.getByRole("alert")).toHaveText(
    t("manager:spreadsheet.blocked", { count: 1 }),
  )
  await expect(
    review.getByText(t("errors:quizz.tooLarge"), { exact: false }),
  ).toBeVisible()
  await expect(
    review.getByRole("button", { name: t("manager:spreadsheet.confirm") }),
  ).toBeDisabled()
  expect(readQuizz(subject)).toBeUndefined()
})

test("shows separate correction codes and character counts for each invalid field", async ({
  page,
}) => {
  const subject = `Correction map ${Date.now()}`
  seedQuizz(subject, {
    questions: [
      {
        type: "single",
        question: "q".repeat(121),
        answers: ["Yes", "b".repeat(76), "c".repeat(80)],
        solutions: [0],
        cooldown: 5,
        time: 30,
      },
    ],
  })
  await openQuizzTab(page)
  await quizzRow(page, subject)
    .getByTitle(t("manager:spreadsheet.export"))
    .click()
  const review = page.getByRole("dialog")
  await Promise.all(
    (
      [
        ["Q1", 121, 120],
        ["B1", 76, 75],
        ["C1", 80, 75],
      ] as const
    ).map(([code, count, limit]) =>
      expect(
        review.getByText(
          `${code}: ${t("manager:spreadsheet.fieldLength", { count, limit })}`,
          { exact: true },
        ),
      ).toBeVisible(),
    ),
  )
  await expect(
    review.getByRole("button", { name: t("manager:spreadsheet.confirm") }),
  ).toBeDisabled()
  await page.screenshot({ path: "test-results/spreadsheet-correction-map.png" })
})

test("maps imported fields to Q5, C12, B30 and C30 instead of worksheet rows", async ({
  page,
}) => {
  await openQuizzTab(page)
  await page
    .getByLabel(t("manager:spreadsheet.import"), { exact: true })
    .setInputFiles("fixtures/spreadsheets/correction-map.xlsx")
  const review = page.getByRole("dialog")
  await Promise.all(
    (
      [
        ["Q5", 121, 120],
        ["C12", 80, 75],
        ["B30", 76, 75],
        ["C30", 80, 75],
      ] as const
    ).map(([code, count, limit]) =>
      expect(
        review.getByText(
          `${code}: ${t("manager:spreadsheet.fieldLength", { count, limit })}`,
          { exact: true },
        ),
      ).toBeVisible(),
    ),
  )
  await expect(
    review.getByRole("button", { name: t("manager:spreadsheet.confirm") }),
  ).toBeDisabled()
  await page.screenshot({
    path: "test-results/spreadsheet-import-correction-map.png",
  })
})
