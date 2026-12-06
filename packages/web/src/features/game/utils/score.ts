export const calculatePercentages = (
  objectResponses: Record<string, number>,
): Partial<Record<string, string>> => {
  const keys = Object.keys(objectResponses)
  const values = Object.values(objectResponses)

  if (!values.length) {
    return {}
  }

  const totalSum = values.reduce(
    (accumulator, currentValue) => accumulator + currentValue,
    0,
  )

  const result: Record<string, string> = {}

  keys.forEach((key) => {
    result[key] =
      totalSum === 0
        ? "0%"
        : `${((objectResponses[key] / totalSum) * 100).toFixed()}%`
  })

  return result
}
