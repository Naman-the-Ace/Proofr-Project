import { jsonSafe } from '@/lib/json'

describe('jsonSafe', () => {
  it('converts bigint values to numbers', () => {
    expect(jsonSafe({ fundingTotalUsd: BigInt('5000000000') })).toEqual({
      fundingTotalUsd: 5000000000,
    })
  })

  it('converts nested bigints inside arrays and objects', () => {
    const result = jsonSafe({
      matches: [
        { founder: { startup: { fundingTotalUsd: BigInt('3000000000') } } },
      ],
    })

    expect(result.matches[0].founder.startup.fundingTotalUsd).toBe(3000000000)
  })

  it('preserves null values', () => {
    expect(jsonSafe({ fundingTotalUsd: null })).toEqual({ fundingTotalUsd: null })
  })

  it('preserves Date instances so JSON.stringify can serialise them', () => {
    const date = new Date('2023-08-01T00:00:00.000Z')
    const result = jsonSafe({ createdAt: date })

    expect(result.createdAt).toBeInstanceOf(Date)
    expect(JSON.parse(JSON.stringify(result)).createdAt).toBe('2023-08-01T00:00:00.000Z')
  })

  it('leaves strings, numbers and booleans untouched', () => {
    expect(jsonSafe({ a: 'x', b: 1, c: true })).toEqual({ a: 'x', b: 1, c: true })
  })

  it('does not throw when serialising a bigint payload', () => {
    const payload = { founder: { startup: { fundingTotalUsd: BigInt('2300000000') } } }

    expect(() => JSON.stringify(jsonSafe(payload))).not.toThrow()
    expect(JSON.parse(JSON.stringify(jsonSafe(payload))).founder.startup.fundingTotalUsd).toBe(
      2300000000
    )
  })
})
