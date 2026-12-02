import { describe, expect, it } from 'vitest'
import { canInvoke, payloadSize } from './ipcPolicy'

describe('IPC policy', () => {
  it('restricts output renderers to explicitly allowed channels', () => {
    expect(canInvoke('output', ['operator'], true)).toBe(false)
    expect(canInvoke('output', ['operator', 'output'], true)).toBe(true)
  })

  it('rejects unknown senders and child frames', () => {
    expect(canInvoke(null, ['operator'], true)).toBe(false)
    expect(canInvoke('operator', ['operator'], false)).toBe(false)
  })

  it('measures serialized input and rejects cyclic structures', () => {
    expect(payloadSize(['abc'])).toBeGreaterThan(0)
    const cyclic: Record<string, unknown> = {}
    cyclic.self = cyclic
    expect(payloadSize([cyclic])).toBe(Number.POSITIVE_INFINITY)
  })
})
