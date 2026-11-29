import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

/** gowa's POST /call/{id}/media ICE fields (same shape as RTCIceServer). */
export interface MediaIce {
  ice_servers: RTCIceServer[]
  ice_transport_policy: 'all' | 'relay'
}

export type ParsedIce =
  { servers: RTCIceServer[]; error?: undefined } | { servers?: undefined; error: string }

/**
 * Parses a JSON array of RTCIceServer (urls: string or array). Empty input means "no
 * TURN" and yields []. TURN URLs need username and credential.
 */
export function parseIceServers(json: string): ParsedIce {
  const text = json.trim()
  if (!text) return { servers: [] }
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return { error: 'Not valid JSON' }
  }
  const list = Array.isArray(value) ? value : [value]
  const servers: RTCIceServer[] = []
  for (const [i, raw] of list.entries()) {
    if (!raw || typeof raw !== 'object') return { error: `Server ${i + 1} is not an object` }
    const entry = raw as Record<string, unknown>
    const urls = typeof entry.urls === 'string' ? [entry.urls] : entry.urls
    if (!Array.isArray(urls) || urls.length === 0 || urls.some((u) => typeof u !== 'string'))
      return { error: `Server ${i + 1}: urls must be a string or an array of strings` }
    const schemes = (urls as string[]).map((u) => u.trim().split(':')[0].toLowerCase())
    if (schemes.some((s) => !['stun', 'stuns', 'turn', 'turns'].includes(s)))
      return { error: `Server ${i + 1}: use stun:, turn: or turns: URLs` }
    const isTurn = schemes.some((s) => s === 'turn' || s === 'turns')
    const username = typeof entry.username === 'string' ? entry.username : undefined
    const credential = typeof entry.credential === 'string' ? entry.credential : undefined
    if (isTurn && (!username || !credential))
      return { error: `Server ${i + 1}: TURN needs username and credential` }
    servers.push({
      urls: urls as string[],
      ...(username && { username }),
      ...(credential && { credential }),
    })
  }
  return { servers }
}

export function hasTurn(servers: RTCIceServer[]): boolean {
  return servers.some((s) =>
    (Array.isArray(s.urls) ? s.urls : [s.urls]).some((u) => /^turns?:/i.test(u.trim())),
  )
}

interface CallIceState {
  /** JSON array of RTCIceServer for this browser (and gowa, if sendToGowa). */
  serversJson: string
  /** Force media through TURN (iceTransportPolicy "relay") on both sides. */
  relayOnly: boolean
  /** Also send the servers to gowa in POST /call/{id}/media (its own side of the connection). */
  sendToGowa: boolean
  setServersJson: (json: string) => void
  setRelayOnly: (relay: boolean) => void
  setSendToGowa: (send: boolean) => void
}

/** Local-test TURN settings, kept in this browser like the server credentials. */
export const useCallIce = create<CallIceState>()(
  persist(
    (set) => ({
      serversJson: '',
      relayOnly: false,
      sendToGowa: true,
      setServersJson: (serversJson) => set({ serversJson }),
      setRelayOnly: (relayOnly) => set({ relayOnly }),
      setSendToGowa: (sendToGowa) => set({ sendToGowa }),
    }),
    { name: 'gowa-ui.call-ice.v1', storage: createJSONStorage(() => localStorage) },
  ),
)

/**
 * Resolves the settings into the browser's RTCConfiguration and the optional ICE fields
 * for gowa. Invalid JSON throws so a call does not start on a silently ignored config.
 */
export function resolveCallIce(
  state: Pick<CallIceState, 'serversJson' | 'relayOnly' | 'sendToGowa'>,
): {
  rtc: RTCConfiguration
  gowa?: MediaIce
} {
  const parsed = parseIceServers(state.serversJson)
  if (parsed.error !== undefined) throw new Error(`TURN settings: ${parsed.error}`)
  const servers = parsed.servers
  if (state.relayOnly && !hasTurn(servers))
    throw new Error('TURN settings: "relay only" needs a turn: or turns: server')
  const policy: RTCIceTransportPolicy = state.relayOnly ? 'relay' : 'all'
  const rtc: RTCConfiguration = servers.length
    ? { iceServers: servers, iceTransportPolicy: policy }
    : {}
  const gowa =
    servers.length && state.sendToGowa
      ? { ice_servers: servers, ice_transport_policy: policy }
      : undefined
  return { rtc, gowa }
}
