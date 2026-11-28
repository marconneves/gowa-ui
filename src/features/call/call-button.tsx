import { Phone, Video } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAppInfo } from '@/hooks/use-app-info'
import { useDeviceStore } from '@/stores/device'
import { dialableNumber } from './format'
import { useLiveCall } from './live-call-store'

/**
 * Voice/video call button for a contact (chat header, recipient bar). Renders nothing
 * on servers without live_calls or for targets that cannot be called (groups).
 */
export function CallButton({
  target,
  size = 'icon',
}: {
  /** A phone number or a user JID. */
  target: string
  size?: 'icon' | 'sm'
}) {
  const { data: info } = useAppInfo()
  const deviceId = useDeviceStore((state) => state.selectedDeviceId)
  const start = useLiveCall((state) => state.start)
  const live = useLiveCall((state) => !!state.call?.live)
  const phone = target.includes('@') ? dialableNumber(target) : target.replace(/[^\d]/g, '')

  if (!info?.live_calls || !deviceId || !phone) return null

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size={size}
          aria-label={`Call ${phone}`}
          title={live ? 'A call is already in progress' : `Call ${phone}`}
          disabled={live}
        >
          <Phone className="size-4" />
          {size === 'sm' && 'Call'}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => void start(deviceId, phone, false)}>
          <Phone className="size-4" /> Voice call
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => void start(deviceId, phone, true)}>
          <Video className="size-4" /> Video call
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
