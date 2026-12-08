import { describe, expect, it } from 'vitest'
import { createSampleData } from './sample.ts'
import { deserialize, serialize } from './storage.ts'

describe('保存', () => {
  it('サンプルは JSON を往復できる', () => {
    const sample = createSampleData()
    expect(deserialize(serialize(sample))).toEqual(sample)
  })

  it('壊れた JSON は読み込まない', () => {
    expect(deserialize('not json')).toBeNull()
    expect(deserialize('{"version":1}')).toBeNull()
    expect(deserialize('{"version":2,"dataset":"real","theme":"light"}')).toBeNull()
  })
})
