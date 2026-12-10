import ExcelJS from "exceljs"
import {
  quizzValidator,
  type QuizzValidated,
} from "@razzia/common/validators/quizz"

export const KAHOOT_TIMES = [5, 10, 20, 30, 60, 120]

export const MAX_SPREADSHEET_BYTES = 1024 * 1024

const MAX_QUESTIONS = 100

export interface SpreadsheetIssue {
  row: number
  key: string
  question?: number
  answer?: string
  length?: number
  limit?: number
}

export interface SpreadsheetReview {
  quizz: QuizzValidated

  errors: SpreadsheetIssue[]

  warnings: SpreadsheetIssue[]
}

const issue = (row: number, key: string): SpreadsheetIssue => ({ row, key })

export const reviewExport = (quizz: QuizzValidated) => {
  const errors: SpreadsheetIssue[] = []

  const warnings: SpreadsheetIssue[] = []

  if (quizz.gameMode !== "quiz") {
    errors.push(issue(0, "mode"))
  }

  if (quizz.questions.length > MAX_QUESTIONS) {
    errors.push(issue(0, "count"))
  }

  quizz.questions.forEach((q, i) => {
    const row = i + 1

    if (q.type === "estimation") {
      errors.push(issue(row, "type"))
    }

    if (!q.question.trim() || q.question.length > 120) {
      errors.push({
        ...issue(row, "question"),
        question: row,
        length: q.question.length,
        limit: 120,
      })
    }

    if (q.answers.length < 2 || q.answers.length > 4) {
      errors.push(issue(row, "answers"))
    }

    q.answers.forEach((answer, index) => {
      if (!answer.trim() || answer.length > 75) {
        errors.push({
          ...issue(row, "answers"),
          question: row,
          answer: String.fromCharCode(65 + index),
          length: answer.length,
          limit: 75,
        })
      }
    })

    if (!KAHOOT_TIMES.includes(q.time)) {
      errors.push(issue(row, "time"))
    }

    if (
      !q.solutions?.length ||
      new Set(q.solutions).size !== q.solutions.length ||
      q.solutions.some(
        (s) => !Number.isInteger(s) || s < 0 || s >= q.answers.length,
      )
    ) {
      errors.push(issue(row, "solutions"))
    }

    if (q.media || q.note || q.category) {
      warnings.push(issue(row, "metadata"))
    }

    if (
      q.cooldown !== 5 ||
      (q.maxPoints !== undefined && q.maxPoints !== 1000) ||
      (q.penalty ?? 0) !== 0 ||
      q.type === "multi"
    ) {
      warnings.push(issue(row, "scoring"))
    }
  })

  return { errors, warnings }
}

export const writeKahoot = async (
  quizz: QuizzValidated,
): Promise<ArrayBuffer> => {
  if (reviewExport(quizz).errors.length) {
    throw new Error("incompatible")
  }

  const workbook = new ExcelJS.Workbook()

  const sheet = workbook.addWorksheet("Sheet1")

  sheet.getCell("B2").value = "Quiz template"

  sheet.getCell("B3").value =
    "Questions: 120 characters. Answers: 75 characters. Correct answers: comma-separated numbers."

  sheet.getRow(8).values = [
    "",
    "Question - 120 max length",
    "Answer 1 - 75 max length",
    "Answer 2 - 75 max length",
    "Answer 3 - 75 max length",
    "Answer 4 - 75 max length",
    "Time limit",
    "Correct answer(s)",
  ]

  quizz.questions.forEach((q, i) => {
    sheet.getRow(i + 9).values = [
      i + 1,
      q.question,
      ...Array.from({ length: 4 }, (_, a) => q.answers[a] ?? ""),
      q.time,
      q.solutions?.map((s) => s + 1).join(","),
    ]
  })

  sheet.getColumn(2).width = 60

  for (const col of [3, 4, 5, 6]) {
    sheet.getColumn(col).width = 25
  }

  sheet.getColumn(7).width = 16

  sheet.getColumn(8).width = 22

  sheet.getRow(8).font = { bold: true }

  return new Uint8Array(await workbook.xlsx.writeBuffer()).buffer
}

// Reject oversized declared ZIP contents before the XLSX parser allocates them.
const checkArchive = (buffer: ArrayBuffer) => {
  const view = new DataView(new Uint8Array(buffer).buffer)
  let end = view.byteLength - 22

  while (
    end >= Math.max(0, view.byteLength - 65557) &&
    view.getUint32(end, true) !== 0x06054b50
  ) {
    end -= 1
  }

  if (end < 0 || view.getUint32(end, true) !== 0x06054b50) {
    throw new Error("archive")
  }

  const count = view.getUint16(end + 10, true)
  let offset = view.getUint32(end + 16, true)
  let expanded = 0

  if (
    count > 256 ||
    view.getUint16(end + 4, true) !== 0 ||
    view.getUint16(end + 6, true) !== 0
  ) {
    throw new Error("archive")
  }

  for (let i = 0; i < count; i += 1) {
    if (offset + 46 > end || view.getUint32(offset, true) !== 0x02014b50) {
      throw new Error("archive")
    }

    expanded += view.getUint32(offset + 24, true)

    if (
      expanded > 16 * 1024 * 1024 ||
      (view.getUint16(offset + 8, true) & 1) !== 0
    ) {
      throw new Error("archive")
    }

    offset +=
      46 +
      view.getUint16(offset + 28, true) +
      view.getUint16(offset + 30, true) +
      view.getUint16(offset + 32, true)
  }
}

export const readKahoot = async (
  buffer: ArrayBuffer,
  subject: string,
): Promise<SpreadsheetReview> => {
  if (buffer.byteLength > MAX_SPREADSHEET_BYTES) {
    throw new Error("size")
  }

  checkArchive(buffer)

  const workbook = new ExcelJS.Workbook()

  await workbook.xlsx.load(buffer)

  if (
    !workbook.worksheets.length ||
    workbook.worksheets.length > 10 ||
    workbook.worksheets.some((s) => s.rowCount > 1000 || s.columnCount > 20)
  ) {
    throw new Error("template")
  }

  const official = [
    "Question",
    "Answer 1",
    "Answer 2",
    "Answer 3",
    "Answer 4",
    "Time limit",
    "Correct answer(s)",
  ]
  const portuguese = [
    "Número",
    "Tema",
    "Pergunta Kahoot",
    "Alternativa A",
    "Alternativa B",
    "Alternativa C",
    "Alternativa D",
    "Resposta correta",
    "Justificativa / foco de estudo",
  ]
  const matches: Array<{
    sheet: ExcelJS.Worksheet
    header: number
    adapted: boolean
    column: number
  }> = []
  for (const sheet of workbook.worksheets) {
    for (let r = 1; r <= Math.min(sheet.rowCount, 30); r += 1) {
      const column = [1, 2].find((start) =>
        official.every((name, i) =>
          sheet.getCell(r, i + start).text.startsWith(name),
        ),
      )

      if (column !== undefined) {
        matches.push({ sheet, header: r, adapted: false, column })

        break
      }

      if (
        portuguese.every((name, i) => sheet.getCell(r, i + 1).value === name)
      ) {
        matches.push({ sheet, header: r, adapted: true, column: 2 })

        break
      }
    }
  }

  // Never guess which quiz to import when several sheets contain questions.
  if (matches.length !== 1) {
    throw new Error("template")
  }

  const [{ sheet, header, adapted, column }] = matches
  const warnings = [issue(0, "defaults")]

  if (adapted) {
    warnings.push(issue(0, "adapted"))
  }

  if (workbook.worksheets.length > 1) {
    warnings.push(issue(0, "worksheets"))
  }

  const questions: QuizzValidated["questions"] = []

  const errors: SpreadsheetIssue[] = []

  let questionNumber = 0

  for (let r = header + 1; r <= sheet.rowCount; r += 1) {
    const cells = Array.from({ length: adapted ? 8 : 7 }, (_, i) =>
      sheet.getCell(r, i + column),
    )

    if (cells.every((c) => c.value === null || c.value === "")) {
      continue
    }

    questionNumber += 1
    const currentQuestion = questionNumber

    if (cells.some((c) => typeof c.value === "object" && c.value !== null)) {
      errors.push(issue(r, "cell"))

      continue
    }

    const text = cells.map((c) => c.text)
    const values = adapted
      ? [text[1], ...text.slice(2, 6), "30", text[6]]
      : text

    const cooldownColumn = Array.from(
      { length: sheet.columnCount },
      (_, i) => i + 1,
    ).find((index) =>
      /^(cooldown|reading time|tempo de leitura)(\s*\(.*\))?$/iu.test(
        sheet.getCell(header, index).text.trim(),
      ),
    )
    const cooldownCell = cooldownColumn
      ? sheet.getCell(r, cooldownColumn)
      : undefined
    const cooldown =
      !cooldownCell || cooldownCell.text.trim() === ""
        ? 5
        : Number(cooldownCell.text)

    if (
      cooldownCell &&
      typeof cooldownCell.value === "object" &&
      cooldownCell.value !== null
    ) {
      errors.push(issue(r, "cell"))

      continue
    }

    if (!Number.isInteger(cooldown) || cooldown < 3) {
      errors.push(issue(r, "cooldown"))
    }

    const answers = values.slice(1, 5)

    while (answers.at(-1) === "") {
      answers.pop()
    }

    const [, , , , , , raw] = values

    let solutions: number[] = []

    if (adapted && /^[A-D](\s*,\s*[A-D])*$/i.test(raw.trim())) {
      solutions = raw
        .toUpperCase()
        .split(",")
        .map((s) => s.trim().charCodeAt(0) - 65)
    } else if (/^\d+(\s*,\s*\d+)*$/.test(raw)) {
      solutions = raw.split(",").map((s) => Number(s.trim()) - 1)
    }

    const q = {
      type: solutions.length > 1 ? ("multi" as const) : ("single" as const),
      question: values[0],
      ...(adapted ? { category: text[0], note: text[7] } : {}),
      answers,
      solutions,
      cooldown,
      time: Number(values[5]),
      ...(solutions.length > 1
        ? { options: { scoringMode: "strict" as const } }
        : {}),
    }

    const review = reviewExport({ gameMode: "quiz", subject, questions: [q] })

    const rowErrors = review.errors.filter(
      (e) => !adapted || !["question", "answers"].includes(e.key),
    )

    if (adapted) {
      if (!q.question.trim()) {
        rowErrors.push(issue(r, "question"))
      }

      if (answers.length < 2 || answers.some((a) => !a.trim())) {
        rowErrors.push(issue(r, "answers"))
      }

      if (q.question.length > 120 || answers.some((a) => a.length > 75)) {
        warnings.push(issue(r, "lengths"))
      }
    }

    errors.push(
      ...rowErrors.map((e) => ({
        ...e,
        row: r,
        ...(e.question ? { question: currentQuestion } : {}),
      })),
    )

    questions.push(q)
  }

  if (!questions.length) {
    errors.push(issue(0, "empty"))
  }

  if (questions.length > MAX_QUESTIONS) {
    errors.push(issue(0, "count"))
  }

  const quizz = { gameMode: "quiz" as const, subject, questions }

  if (!errors.length) {
    quizzValidator.parse(quizz)
  }

  return { quizz, errors, warnings }
}
