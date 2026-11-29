import { useState, type FormEvent } from 'react'
import { Loader2, Phone, Video } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CallNetworkSettings } from './call-network-settings'
import { hasTurn, parseIceServers, useCallIce } from './ice-settings'
import { useLiveCall } from './live-call-store'

/** Places a voice or video call from this browser (microphone/camera are asked first). */
export function CallDialer({ deviceId }: { deviceId: string }) {
  const [phone, setPhone] = useState('')
  const busy = useLiveCall((state) => state.busy)
  const live = useLiveCall((state) => !!state.call?.live)
  const start = useLiveCall((state) => state.start)
  const digits = phone.replace(/[^\d]/g, '')
  const iceInvalid = useCallIce((state) => {
    const parsed = parseIceServers(state.serversJson)
    return parsed.error !== undefined || (state.relayOnly && !hasTurn(parsed.servers ?? []))
  })

  const call = (video: boolean) => digits && !iceInvalid && void start(deviceId, digits, video)
  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    call(false)
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={onSubmit}>
      <div className="flex flex-col gap-2">
        <Label htmlFor="call-phone">Phone number</Label>
        <Input
          id="call-phone"
          inputMode="tel"
          placeholder="628xxxxxxxxxx"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
        />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button type="submit" disabled={!digits || busy || live || iceInvalid}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Phone className="size-4" />}
          Voice call
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={!digits || busy || live || iceInvalid}
          onClick={() => call(true)}
        >
          <Video className="size-4" /> Video call
        </Button>
      </div>
      <CallNetworkSettings />
      <p className="text-muted-foreground text-xs">
        Audio and video run in this browser; the contact answers on WhatsApp. Calls are recorded on
        the server. Unofficial WhatsApp calling: experimental, with a risk of account bans.
      </p>
    </form>
  )
}
