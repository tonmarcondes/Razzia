import { describe, expect, it } from "vitest"
import { calculatePercentages } from "./score"

describe("answer distribution percentages", () => {
  it("keeps unanswered options at zero when nobody votes", () => {
    expect(calculatePercentages({ 0: 0, 1: 0, 2: 0, 3: 0 })).toEqual({
      0: "0%",
      1: "0%",
      2: "0%",
      3: "0%",
    })
  })
  it("preserves minority and zero counts beside a dominant answer", () => {
    expect(calculatePercentages({ 0: 98, 1: 1, 2: 1, 3: 0 })).toEqual({
      0: "98%",
      1: "1%",
      2: "1%",
      3: "0%",
    })
    expect(calculatePercentages({})).toEqual({})
  })
})
