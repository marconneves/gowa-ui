import { useEffect, useRef } from 'react'
import { Loader2, Mic, MicOff, Minimize2, Phone, PhoneOff, Video, VideoOff, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useAppInfo } from '@/hooks/use-app-info'
import { cn } from '@/lib/utils'
import { useDeviceStore } from '@/stores/device'
import { callReasonLabel, callStateLabel, dialableNumber, formatCallDuration } from './format'
import { useLiveCall } from './live-call-store'

const INCOMING_POLL_MS = 3000

function StreamVideo({
  stream,
  muted = false,
  className,
}: {
  stream: MediaStream | null
  muted?: boolean
  className?: string
}) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    if (ref.current && ref.current.srcObject !== stream) ref.current.srcObject = stream
  }, [stream])
  return <video ref={ref} autoPlay playsInline muted={muted} className={className} />
}

/**
 * The live call panel, floating over every page while a call exists: state, timer,
 * mute, camera, hang up, video and link stats. Shown only on gowa servers with
 * live_calls.
 */
export function CallDock() {
  const { data: info } = useAppInfo()
  const deviceId = useDeviceStore((state) => state.selectedDeviceId)
  const s = useLiveCall()

  // Pick up a call in progress, and notice incoming calls ringing for this device.
  useEffect(() => {
    if (!info?.live_calls || !deviceId) return
    const check = () => void useLiveCall.getState().resume(deviceId)
    check()
    const timer = setInterval(() => {
      if (!useLiveCall.getState().call?.live) check()
    }, INCOMING_POLL_MS)
    return () => clearInterval(timer)
  }, [info?.live_calls, deviceId])

  // The ended-call summary closes itself so it does not keep covering the page.
  const endedId = s.call && !s.call.live && !s.error ? s.call.call_id : null
  useEffect(() => {
    if (!endedId) return
    const timer = setTimeout(() => {
      if (useLiveCall.getState().call?.call_id === endedId) useLiveCall.getState().dismiss()
    }, 8000)
    return () => clearTimeout(timer)
  }, [endedId])

  if (!info?.live_calls || !s.call) return null
  const { call } = s
  const peer = call.from || call.to || dialableNumber(call.chat_jid) || call.chat_jid
  const incomingRinging = call.live && call.direction === 'incoming' && !call.accepted_at
  const timer = call.accepted_at
    ? formatCallDuration(call.duration_sec)
    : call.live
      ? `ringing ${formatCallDuration(call.ring_sec)}`
      : ''
  const showVideo = call.live && (s.cameraOn || call.peer_video || call.video || !!s.remoteStream)

  if (!s.open) {
    return (
      <button
        type="button"
        onClick={() => s.setOpen(true)}
        className={cn(
          'fixed right-5 bottom-5 z-50 flex h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold shadow-lg',
          call.live
            ? 'bg-destructive animate-pulse text-white'
            : 'bg-primary text-primary-foreground',
        )}
        aria-label="Open call panel"
      >
        <Phone className="size-4" />
        {incomingRinging
          ? `Incoming call · ${peer}`
          : call.live
            ? `${callStateLabel[call.state]} ${timer}`
            : callStateLabel[call.state]}
      </button>
    )
  }

  return (
    <Card
      role="dialog"
      aria-label="Call"
      className="fixed right-5 bottom-5 z-50 flex w-[min(360px,calc(100vw-2.5rem))] flex-col gap-3 p-4 shadow-xl"
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-lg leading-tight font-semibold">
            {incomingRinging
              ? `Incoming ${call.video ? 'video ' : ''}call`
              : callStateLabel[call.state]}
          </p>
          <p className="text-muted-foreground truncate font-mono text-xs">
            {peer}
            {call.video ? ' · video' : ''}
          </p>
          <p className="text-sm tabular-nums">
            {call.live
              ? timer
              : `${callReasonLabel(call.reason)} · ${formatCallDuration(call.duration_sec)}`}
          </p>
        </div>
        {call.live ? (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Minimize"
            onClick={() => s.setOpen(false)}
          >
            <Minimize2 className="size-4" />
          </Button>
        ) : (
          <Button variant="ghost" size="icon" aria-label="Close" onClick={s.dismiss}>
            <X className="size-4" />
          </Button>
        )}
      </div>

      {showVideo && (
        <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-black">
          <StreamVideo stream={s.remoteStream} className="size-full object-cover" />
          {s.cameraOn && (
            <StreamVideo
              stream={s.localStream}
              muted
              className="absolute right-2 bottom-2 w-1/3 rounded-md border-2 border-white/60 object-cover"
            />
          )}
        </div>
      )}

      {incomingRinging && (
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={() => void s.answer(call.video)} disabled={s.busy}>
            {s.busy ? <Loader2 className="size-4 animate-spin" /> : <Phone className="size-4" />}
            Answer
          </Button>
          <Button variant="destructive" onClick={() => void s.decline()} disabled={s.busy}>
            <PhoneOff className="size-4" /> Decline
          </Button>
        </div>
      )}

      {call.live && !s.joined && !incomingRinging && (
        <div className="flex flex-col gap-2">
          <Button onClick={() => void s.join()} disabled={s.busy}>
            {s.busy ? <Loader2 className="size-4 animate-spin" /> : <Mic className="size-4" />}
            Join with this browser
          </Button>
          <p className="text-muted-foreground text-xs">
            This call has no audio here yet (it was started elsewhere or the page was reloaded).
          </p>
        </div>
      )}

      {call.live && s.joined && (
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant={s.muted ? 'default' : 'secondary'}
            onClick={s.toggleMute}
            aria-pressed={s.muted}
          >
            {s.muted ? <MicOff className="size-4" /> : <Mic className="size-4" />}
            {s.muted ? 'Unmute' : 'Mute'}
          </Button>
          <Button
            variant={s.cameraOn ? 'default' : 'secondary'}
            onClick={() => void s.toggleCamera()}
            aria-pressed={s.cameraOn}
          >
            {s.cameraOn ? <Video className="size-4" /> : <VideoOff className="size-4" />}
            Camera
          </Button>
        </div>
      )}

      {call.live && !incomingRinging && (
        <Button variant="destructive" onClick={() => void s.hangUp()}>
          <PhoneOff className="size-4" /> Hang up
        </Button>
      )}

      {s.busy && !call.live && (
        <Loader2 className="text-muted-foreground mx-auto size-4 animate-spin" />
      )}
      {s.error && <p className="text-destructive text-sm">{s.error}</p>}

      {call.live && s.joined && (
        <p className="text-muted-foreground text-[11px] tabular-nums">
          {[
            s.browserStats.path &&
              `path ${s.browserStats.path === 'relay' ? 'TURN relay' : s.browserStats.path}`,
            s.browserStats.rttMs != null && `rtt ${s.browserStats.rttMs} ms`,
            s.browserStats.jitterMs != null && `jitter ${s.browserStats.jitterMs} ms`,
            s.browserStats.packetsLost != null && `lost ${s.browserStats.packetsLost}`,
            call.stats?.media_candidate_local != null &&
              `gowa path ${call.stats.media_candidate_local}`,
            call.stats?.mic_underruns != null && `mic underruns ${call.stats.mic_underruns}`,
            call.stats?.video_units_to_whatsapp != null &&
              `video ↑${call.stats.video_units_to_whatsapp} ↓${call.stats.video_units_to_browser ?? 0}`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}
    </Card>
  )
}
