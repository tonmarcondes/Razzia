import ExcelJS from "exceljs"
import { describe, expect, it } from "vitest"
import type { QuizzValidated } from "@razzia/common/validators/quizz"
import { readKahoot, reviewExport, writeKahoot } from "./kahoot"
const quiz = (): QuizzValidated => ({
  gameMode: "quiz",
  subject: "Aviação",
  questions: [
    {
      type: "multi",
      question: "Quais?",
      answers: ["Ação", "Não", "Sim"],
      solutions: [0, 2],
      cooldown: 5,
      time: 30,
      options: { scoringMode: "strict" },
    },
  ],
})
describe("Kahoot spreadsheet exchange", () => {
  it("rejects archives whose declared expanded contents exceed the budget", async () => {
    const data = new Uint8Array(await writeKahoot(quiz()))
    const view = new DataView(data.buffer)
    for (let i = 0; i < data.length - 46; i += 1) {
      if (view.getUint32(i, true) === 0x02014b50) {
        view.setUint32(i + 24, 17 * 1024 * 1024, true)

        break
      }
    }
    await expect(readKahoot(data.buffer, "x")).rejects.toThrow("archive")
  })
  it("preserves Portuguese, answer order, multiple correct answers and time", async () => {
    const original = quiz()
    const result = await readKahoot(
      await writeKahoot(original),
      original.subject,
    )
    expect(result.errors).toEqual([])
    expect(result.quizz).toEqual(original)
  })
  it("writes official template coordinates and literal formula-like text", async () => {
    const q = quiz()
    q.questions[0].question = "=1+1"
    const w = new ExcelJS.Workbook()
    await w.xlsx.load(await writeKahoot(q))
    expect(w.worksheets[0].getCell("B9").value).toBe("=1+1")
    expect(w.worksheets[0].getCell("H9").value).toBe("1,3")
  })
  it("blocks incompatible questions without silently truncating", async () => {
    const q = quiz()
    q.questions[0].question = "a".repeat(121)
    q.questions[0].time = 15
    expect(reviewExport(q).errors.map((e) => e.key)).toEqual([
      "question",
      "time",
    ])
    await expect(writeKahoot(q)).rejects.toThrow()
  })
  it("warns about fields not transported", () => {
    const q = quiz()
    q.questions[0].media = { type: "image", url: "/media/example.png" }
    expect(reviewExport(q).warnings.map((e) => e.key)).toEqual([
      "metadata",
      "scoring",
    ])
  })
  it("rejects reports and oversized files", async () => {
    await expect(
      readKahoot(new ArrayBuffer(1024 * 1024 + 1), "x"),
    ).rejects.toThrow("size")
    const w = new ExcelJS.Workbook()
    w.addWorksheet("Report").addRow(["Nickname", "Score"])
    await expect(readKahoot(await w.xlsx.writeBuffer(), "x")).rejects.toThrow(
      "template",
    )
  })
  it("reports original row numbers and refuses formulas, gaps and invalid solution indexes", async () => {
    const w = new ExcelJS.Workbook()
    await w.xlsx.load(await writeKahoot(quiz()))
    const [s] = w.worksheets
    s.getCell("H9").value = "4"
    s.getCell("D9").value = ""
    s.getRow(10).values = [2, { formula: "1+1" }, "Yes", "No", "", "", 30, 1]
    const result = await readKahoot(await w.xlsx.writeBuffer(), "x")
    expect(result.errors).toEqual(
      expect.arrayContaining([
        {
          row: 9,
          key: "answers",
          question: 1,
          answer: "B",
          length: 0,
          limit: 75,
        },
        { row: 9, key: "solutions" },
        { row: 10, key: "cell" },
      ]),
    )
  })
  it("rejects survey mode and duplicate correct answers", () => {
    const q = quiz()
    q.gameMode = "survey"
    q.questions[0].solutions = [0, 0]
    expect(reviewExport(q).errors.map((e) => e.key)).toEqual([
      "mode",
      "solutions",
    ])
  })
})

const portugueseWorkbook = () => {
  const w = new ExcelJS.Workbook()
  w.addWorksheet("Lista de temas").addRow([
    "Nº",
    "Tema prioritário",
    "Foco de estudo",
  ])
  const s = w.addWorksheet("Questões")
  s.addRow([
    "Número",
    "Tema",
    "Pergunta Kahoot",
    "Alternativa A",
    "Alternativa B",
    "Alternativa C",
    "Alternativa D",
    "Resposta correta",
    "Justificativa / foco de estudo",
  ])
  s.addRow([
    1,
    "Aviação",
    "Qual alternativa?",
    "Ação",
    "Não",
    "Sim",
    "Outra",
    "C",
    "Explicação",
  ])

  return { w, s }
}

describe("Portuguese question workbook", () => {
  it("selects the question sheet and preserves letters, topic and explanation", async () => {
    const { w } = portugueseWorkbook()
    const result = await readKahoot(await w.xlsx.writeBuffer(), "Treinamento")
    expect(result.errors).toEqual([])
    expect(result.quizz.questions).toEqual([
      {
        type: "single",
        question: "Qual alternativa?",
        answers: ["Ação", "Não", "Sim", "Outra"],
        solutions: [2],
        category: "Aviação",
        note: "Explicação",
        cooldown: 5,
        time: 30,
      },
    ])
    expect(result.warnings.map((i) => i.key)).toEqual([
      "defaults",
      "adapted",
      "worksheets",
    ])
  })
  it("preserves long text without weakening official export limits", async () => {
    const { w, s } = portugueseWorkbook()
    s.getCell("D2").value = "A".repeat(90)
    const result = await readKahoot(await w.xlsx.writeBuffer(), "x")
    expect(result.errors).toEqual([])
    expect(result.quizz.questions[0].answers[0]).toHaveLength(90)
    expect(result.warnings).toContainEqual({ row: 2, key: "lengths" })
    expect(reviewExport(result.quizz).errors).toContainEqual({
      row: 1,
      key: "answers",
      question: 1,
      answer: "A",
      length: 90,
      limit: 75,
    })
  })
  it("rejects ambiguous worksheets", async () => {
    const { w, s } = portugueseWorkbook()
    w.addWorksheet("Other questions").addRow(s.getRow(1).values)
    await expect(readKahoot(await w.xlsx.writeBuffer(), "x")).rejects.toThrow(
      "template",
    )
  })
  it("reports invalid letters, duplicates, gaps and formulas in metadata", async () => {
    await Promise.all(
      ["E", "A,A"].map(async (answer) => {
        const { w, s } = portugueseWorkbook()
        s.getCell("H2").value = answer
        expect(
          (await readKahoot(await w.xlsx.writeBuffer(), "x")).errors,
        ).toContainEqual({ row: 2, key: "solutions" })
      }),
    )
    const { w, s } = portugueseWorkbook()
    s.getCell("E2").value = ""
    expect(
      (await readKahoot(await w.xlsx.writeBuffer(), "x")).errors,
    ).toContainEqual({ row: 2, key: "answers" })
    s.getCell("I2").value = { formula: "1+1" }
    expect(
      (await readKahoot(await w.xlsx.writeBuffer(), "x")).errors,
    ).toContainEqual({ row: 2, key: "cell" })
  })
  it("maps multiple letter solutions without reordering answers", async () => {
    const { w, s } = portugueseWorkbook()
    s.getCell("H2").value = "a, D"
    const result = await readKahoot(await w.xlsx.writeBuffer(), "x")
    expect(result.errors).toEqual([])
    expect(result.quizz.questions[0]).toMatchObject({
      type: "multi",
      solutions: [0, 3],
      options: { scoringMode: "strict" },
    })
  })
})

const unnumberedWorkbook = () => {
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet("Questions")
  sheet.addRow([
    "Question - max 120 characters",
    "Answer 1 - max 75 characters",
    "Answer 2 - max 75 characters",
    "Answer 3 - max 75 characters",
    "Answer 4 - max 75 characters",
    "Time limit (sec)",
    "Correct answer(s)",
  ])
  sheet.addRow([
    "Qual é a unidade de resistência?",
    "Volt",
    "Ohm (Ω)",
    "Ampère",
    "Watt",
    20,
    "2",
  ])
  sheet.addRow([
    "Quais alternativas?",
    "Ação",
    "Não",
    "Sim",
    "Outra",
    30,
    "1,3",
  ])

  return { workbook, sheet }
}

describe("Kahoot template without a numbering column", () => {
  it("preserves question text, alternatives, times and correct answers from columns A–G", async () => {
    const { workbook } = unnumberedWorkbook()
    const result = await readKahoot(
      await workbook.xlsx.writeBuffer(),
      "Eletricidade",
    )
    expect(result.errors).toEqual([])
    expect(result.quizz.questions).toEqual([
      {
        type: "single",
        question: "Qual é a unidade de resistência?",
        answers: ["Volt", "Ohm (Ω)", "Ampère", "Watt"],
        solutions: [1],
        cooldown: 5,
        time: 20,
      },
      {
        type: "multi",
        question: "Quais alternativas?",
        answers: ["Ação", "Não", "Sim", "Outra"],
        solutions: [0, 2],
        cooldown: 5,
        time: 30,
        options: { scoringMode: "strict" },
      },
    ])
    const roundTrip = await readKahoot(
      await writeKahoot(result.quizz),
      "Eletricidade",
    )
    expect(roundTrip.quizz).toEqual(result.quizz)
  })
  it("keeps source row numbers and rejects formulas and nonexistent correct answers", async () => {
    const { workbook, sheet } = unnumberedWorkbook()
    sheet.getCell("G2").value = "5"
    sheet.getCell("A3").value = { formula: "1+1" }
    const result = await readKahoot(await workbook.xlsx.writeBuffer(), "Test")
    expect(result.errors).toEqual([
      { row: 2, key: "solutions" },
      { row: 3, key: "cell" },
    ])
  })
  it("refuses ambiguous workbooks containing both numbered and unnumbered question sheets", async () => {
    const { workbook } = unnumberedWorkbook()
    const numbered = new ExcelJS.Workbook()
    await numbered.xlsx.load(await writeKahoot(quiz()))
    const copy = workbook.addWorksheet("Numbered")
    numbered.worksheets[0].eachRow((row, index) => {
      copy.getRow(index).values = row.values
    })
    await expect(
      readKahoot(await workbook.xlsx.writeBuffer(), "Test"),
    ).rejects.toThrow("template")
  })
})

describe("spreadsheet correction map", () => {
  it("identifies each invalid alternative and question independently of header and blank rows", async () => {
    const w = new ExcelJS.Workbook()
    await w.xlsx.load(await writeKahoot(quiz()))
    const [s] = w.worksheets
    s.getCell("B9").value = "q".repeat(121)
    s.getCell("D9").value = "b".repeat(76)
    s.getCell("E9").value = "c".repeat(80)
    s.getRow(11).values = [99, "Next", "Yes", "No", "c".repeat(77), "", 30, 1]
    const result = await readKahoot(await w.xlsx.writeBuffer(), "Map")
    expect(result.errors).toEqual([
      { row: 9, key: "question", question: 1, length: 121, limit: 120 },
      {
        row: 9,
        key: "answers",
        question: 1,
        answer: "B",
        length: 76,
        limit: 75,
      },
      {
        row: 9,
        key: "answers",
        question: 1,
        answer: "C",
        length: 80,
        limit: 75,
      },
      {
        row: 11,
        key: "answers",
        question: 2,
        answer: "C",
        length: 77,
        limit: 75,
      },
    ])
    expect(result.quizz.questions[0].answers[2]).toHaveLength(80)
  })
})

describe("optional spreadsheet reading time", () => {
  it("imports cooldown without an upper limit and keeps the default for blank cells", async () => {
    const { workbook, sheet } = unnumberedWorkbook()
    sheet.getCell("H1").value = "cooldown"
    sheet.getCell("H2").value = 3600
    const result = await readKahoot(
      await workbook.xlsx.writeBuffer(),
      "Reading",
    )
    expect(result.errors).toEqual([])
    expect(result.quizz.questions.map((q) => q.cooldown)).toEqual([3600, 5])
  })
  it.each([2, -1, 4.5, "invalid"])(
    "blocks invalid cooldown %s instead of silently replacing it",
    async (value) => {
      const { workbook, sheet } = unnumberedWorkbook()
      sheet.getCell("H1").value = "Tempo de leitura (segundos)"
      sheet.getCell("H2").value = value
      expect(
        (await readKahoot(await workbook.xlsx.writeBuffer(), "Reading")).errors,
      ).toContainEqual({ row: 2, key: "cooldown" })
    },
  )
  it("accepts three seconds in the numbered template and rejects a formula", async () => {
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(await writeKahoot(quiz()))
    const [sheet] = workbook.worksheets
    sheet.getCell("I8").value = "Reading time"
    sheet.getCell("I9").value = 3
    expect(
      (await readKahoot(await workbook.xlsx.writeBuffer(), "Reading")).quizz
        .questions[0].cooldown,
    ).toBe(3)
    sheet.getCell("I9").value = { formula: "3+2" }
    expect(
      (await readKahoot(await workbook.xlsx.writeBuffer(), "Reading")).errors,
    ).toContainEqual({ row: 9, key: "cell" })
  })
})
