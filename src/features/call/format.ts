import type { CallMetadata, CallState } from '@/api/call'

/** m:ss (or h:mm:ss) for call durations. */
export function formatCallDuration(seconds: number | undefined): string {
  const total = Math.max(0, Math.round(seconds ?? 0))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = String(total % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

export const callStateLabel: Record<CallState, string> = {
  calling: 'Calling…',
  ringing: 'Ringing…',
  accepted: 'Connecting…',
  active: 'In call',
  rejected: 'Declined',
  ended: 'Call ended',
}

const reasonLabels: Record<string, string> = {
  rejected: 'Declined',
  no_answer: 'No answer',
  local_hangup: 'Ended by you',
  remote_hangup: 'Ended by contact',
  remote_cancelled: 'Cancelled',
  failed: 'Failed',
  interrupted: 'Interrupted',
  missed: 'Missed',
  rejected_elsewhere: 'Declined on another device',
  answered_elsewhere: 'Answered on another device',
}

export function callReasonLabel(reason: string | undefined): string {
  if (!reason) return ''
  return reasonLabels[reason] ?? reason
}

/** Whether a stored call reads as missed/failed rather than connected. */
export function isUnsuccessfulCall(meta: CallMetadata, fromMe: boolean): boolean {
  const outgoing = meta.direction ? meta.direction === 'outgoing' : fromMe
  if (!outgoing) return !meta.accepted_at // legacy incoming rows were never answered
  return !meta.accepted_at && meta.state === 'ended'
}

/** One-line summary of a stored call row, e.g. "Outgoing video call · 2:05". */
export function describeCall(meta: CallMetadata, fromMe: boolean): string {
  const outgoing = meta.direction ? meta.direction === 'outgoing' : fromMe
  const kind = `${outgoing ? 'Outgoing' : 'Incoming'}${meta.video ? ' video' : ''} call`
  if (meta.auto_rejected) return `${kind} · auto-rejected`
  if (meta.state && meta.state !== 'ended') return `${kind} · ${callStateLabel[meta.state]}`
  if (!outgoing && !meta.accepted_at) return `${kind} · ${callReasonLabel(meta.reason) || 'Missed'}`
  if (meta.accepted_at) return `${kind} · ${formatCallDuration(meta.duration_sec)}`
  return `${kind} · ${callReasonLabel(meta.reason) || 'not answered'}`
}

/** Parses the call_metadata JSON string a chat message carries. */
export function parseCallMetadata(raw: string | undefined): CallMetadata | null {
  if (!raw) return null
  try {
    return JSON.parse(raw) as CallMetadata
  } catch {
    return null
  }
}

/** Digits (or the JID user) to dial from a chat JID; groups cannot be called. */
export function dialableNumber(jid: string): string {
  const [user, server] = jid.split('@')
  if (server && server !== 's.whatsapp.net' && server !== 'lid') return ''
  return (user ?? '').split(':')[0]
}
