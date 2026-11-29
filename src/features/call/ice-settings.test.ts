import { describe, expect, it } from 'vitest'
import { hasTurn, parseIceServers, resolveCallIce } from '@/features/call/ice-settings'

const turn = '[{"urls":"turn:t.example.com:3478","username":"u","credential":"p"}]'

describe('parseIceServers', () => {
  it('treats empty input as no servers', () => {
    expect(parseIceServers('  ')).toEqual({ servers: [] })
  })
  it('accepts urls as a string or an array, and a single object', () => {
    expect(parseIceServers(turn).servers?.[0].urls).toEqual(['turn:t.example.com:3478'])
    const many = parseIceServers(
      '{"urls":["turn:a:3478?transport=udp","turns:a:5349?transport=tcp"],"username":"u","credential":"p"}',
    )
    expect(many.servers?.[0].urls).toHaveLength(2)
    expect(parseIceServers('[{"urls":"stun:s.example.com"}]').servers).toHaveLength(1)
  })
  it.each([
    ['not json', 'Not valid JSON'],
    ['[{"urls":42}]', 'urls must be'],
    ['[{"urls":"http://x"}]', 'stun:, turn: or turns:'],
    ['[{"urls":"turn:x:3478"}]', 'username and credential'],
  ])('rejects %s', (input, message) => {
    expect(parseIceServers(input).error).toContain(message)
  })
})

describe('resolveCallIce', () => {
  it('keeps the default connection without servers', () => {
    expect(resolveCallIce({ serversJson: '', relayOnly: false, sendToGowa: true })).toEqual({
      rtc: {},
      gowa: undefined,
    })
  })
  it('applies relay to the browser and sends the servers to gowa', () => {
    const ice = resolveCallIce({ serversJson: turn, relayOnly: true, sendToGowa: true })
    expect(ice.rtc.iceTransportPolicy).toBe('relay')
    expect(ice.gowa?.ice_transport_policy).toBe('relay')
    expect(ice.gowa?.ice_servers[0].credential).toBe('p')
  })
  it('does not send servers to gowa when switched off', () => {
    expect(
      resolveCallIce({ serversJson: turn, relayOnly: false, sendToGowa: false }).gowa,
    ).toBeUndefined()
  })
  it('refuses relay without a TURN server', () => {
    expect(() =>
      resolveCallIce({ serversJson: '[{"urls":"stun:s"}]', relayOnly: true, sendToGowa: true }),
    ).toThrow(/relay only/)
    expect(hasTurn([{ urls: 'stun:s' }])).toBe(false)
  })
})
