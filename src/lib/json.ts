type JsonSafe<T> = T extends bigint
  ? number
  : T extends Date
    ? T
    : T extends readonly (infer U)[]
      ? JsonSafe<U>[]
      : T extends object
        ? { [K in keyof T]: JsonSafe<T[K]> }
        : T

export function jsonSafe<T>(value: T): JsonSafe<T> {
  if (typeof value === 'bigint') {
    return Number(value) as JsonSafe<T>
  }

  if (value instanceof Date) {
    return value as unknown as JsonSafe<T>
  }

  if (Array.isArray(value)) {
    return value.map(item => jsonSafe(item)) as JsonSafe<T>
  }

  if (value && typeof value === 'object') {
    const result: Record<string, unknown> = {}
    for (const [key, item] of Object.entries(value)) {
      result[key] = jsonSafe(item)
    }
    return result as JsonSafe<T>
  }

  return value as JsonSafe<T>
}

export function extractJsonObject(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = fenced ? fenced[1] : text
  const start = candidate.indexOf('{')
  const end = candidate.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) return '{}'
  return candidate.slice(start, end + 1)
}
