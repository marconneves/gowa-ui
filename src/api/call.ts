import { http, results } from '@/lib/http'

const enc = encodeURIComponent

export function rejectCall(payload: { caller_jid: string; call_id: string }) {
  return results<{ status: string }>(http.post('/call/reject', payload))
}

export type CallState = 'calling' | 'ringing' | 'accepted' | 'active' | 'rejected' | 'ended'
export type CallEndReason =
  | 'rejected'
  | 'no_answer'
  | 'local_hangup'
  | 'remote_hangup'
  | 'remote_cancelled'
  | 'failed'
  | 'interrupted'

/** A live call, or a stored outgoing call record (gowa fork, WHATSAPP_CALL_AUDIO). */
export interface CallInfo {
  call_id: string
  device_id: string
  chat_jid: string
  to?: string
  /** Incoming calls: the caller's number (digits), empty when its LID has no known number. */
  from?: string
  from_lid?: string
  direction: 'outgoing' | 'incoming'
  video: boolean
  state: CallState
  reason?: CallEndReason | string
  started_at: string
  accepted_at?: string
  ended_at?: string
  duration_sec: number
  ring_sec: number
  recording_available: boolean
  live: boolean
  /** Browser WebRTC connection state on the server side. */
  media_state?: string
  local_video: boolean
  peer_video: boolean
  stats?: Record<string, number | string>
}

/** The JSON stored on call rows (chat history and /call/logs). */
export interface CallMetadata {
  call_id: string
  auto_rejected: boolean
  remote_platform?: string
  group_jid?: string
  direction?: 'incoming' | 'outgoing'
  video?: boolean
  state?: CallState
  reason?: string
  accepted_at?: string
  ended_at?: string
  duration_sec?: number
  ring_sec?: number
  recording_available?: boolean
}

export interface CallLog {
  id: string
  chat_jid: string
  sender_jid: string
  timestamp: string
  is_from_me: boolean
  call_metadata: CallMetadata
}

export interface CallLogsResponse {
  data: CallLog[]
  pagination: { limit: number; offset: number; total: number }
}

const deviceHeader = (deviceId: string) => ({ headers: { 'X-Device-Id': enc(deviceId) } })

export function listCallLogs(
  deviceId: string,
  params: { limit?: number; offset?: number; chat_jid?: string } = {},
) {
  return results<CallLogsResponse>(http.get('/call/logs', { params, ...deviceHeader(deviceId) }))
}

export function startCall(deviceId: string, payload: { phone: string; video: boolean }) {
  return results<CallInfo>(http.post('/call/start', payload, deviceHeader(deviceId)))
}

export function getActiveCall(deviceId: string) {
  return results<CallInfo | null>(http.get('/call/active', deviceHeader(deviceId)))
}

export function getCall(deviceId: string, callId: string) {
  return results<CallInfo>(http.get(`/call/${enc(callId)}`, deviceHeader(deviceId)))
}

export function endCall(deviceId: string, callId: string) {
  return results<CallInfo>(http.post(`/call/${enc(callId)}/end`, undefined, deviceHeader(deviceId)))
}

export function answerCall(deviceId: string, callId: string) {
  return results<CallInfo>(
    http.post(`/call/${enc(callId)}/answer`, undefined, deviceHeader(deviceId)),
  )
}

/** Declines a ringing incoming live call. */
export function rejectLiveCall(deviceId: string, callId: string) {
  return results<CallInfo>(
    http.post(`/call/${enc(callId)}/reject`, undefined, deviceHeader(deviceId)),
  )
}

export function setCallVideo(deviceId: string, callId: string, enabled: boolean) {
  return results<CallInfo>(
    http.post(`/call/${enc(callId)}/video`, { enabled }, deviceHeader(deviceId)),
  )
}

/**
 * Sends the browser's non-trickle SDP offer and returns gowa's answer. `ice` optionally
 * gives gowa TURN servers for its own side (credentials are never echoed back).
 */
export function connectCallMedia(
  deviceId: string,
  callId: string,
  sdp: string,
  ice?: { ice_servers: RTCIceServer[]; ice_transport_policy: 'all' | 'relay' },
) {
  return results<{ type: 'answer'; sdp: string }>(
    http.post(`/call/${enc(callId)}/media`, { sdp, ...ice }, deviceHeader(deviceId)),
  )
}

/** 16 kHz 16-bit WAV: stereo (left = this device's operator, right = contact) or a mono mix. */
export async function downloadCallRecording(
  deviceId: string,
  callId: string,
  channels: 'stereo' | 'mono' = 'stereo',
): Promise<Blob> {
  const response = await http.get<Blob>(`/call/${enc(callId)}/recording`, {
    params: channels === 'mono' ? { channels } : undefined,
    responseType: 'blob',
    ...deviceHeader(deviceId),
  })
  return response.data
}
