import { Phone, PhoneMissed, Video } from 'lucide-react'
import type { MessageInfo } from '@/api/chat'
import { CallRecording } from './call-recording'
import { describeCall, isUnsuccessfulCall, parseCallMetadata } from './format'

/** Chat-history row for a call (media_type "call"): direction, result, duration, recording. */
export function CallBubble({ message, deviceId }: { message: MessageInfo; deviceId: string }) {
  const meta = parseCallMetadata(message.call_metadata)
  if (!meta) return <p className="text-sm">{message.content || 'Call'}</p>
  const failed = isUnsuccessfulCall(meta, message.is_from_me)
  const Icon = failed ? PhoneMissed : meta.video ? Video : Phone
  return (
    <div className="flex flex-col gap-1.5">
      <p className="flex items-center gap-2 text-sm">
        <Icon className={failed ? 'text-destructive size-4' : 'size-4'} />
        {describeCall(meta, message.is_from_me)}
      </p>
      {meta.recording_available && meta.call_id && (
        <CallRecording deviceId={deviceId} callId={meta.call_id} />
      )}
    </div>
  )
}
