import { useQuery } from '@tanstack/react-query'
import { ArrowDownLeft, ArrowUpRight, Loader2, RefreshCw } from 'lucide-react'
import { listCallLogs } from '@/api/call'
import { Button } from '@/components/ui/button'
import { useAppInfo } from '@/hooks/use-app-info'
import { formatDate } from '@/lib/format'
import { connectionPlaceholder, trackedQueryFn } from '@/lib/private-query'
import { cn } from '@/lib/utils'
import { useConnection } from '@/stores/connection'
import { CallButton } from './call-button'
import { CallRecording } from './call-recording'
import { describeCall, dialableNumber, isUnsuccessfulCall } from './format'
import { useLiveCall } from './live-call-store'

/** Incoming and outgoing calls stored for the device, newest first, with recordings. */
export function CallHistory({ deviceId }: { deviceId: string }) {
  const connectionId = useConnection((state) => state.connectionId)
  const { data: info } = useAppInfo()
  const lastCall = useLiveCall((state) => state.call?.call_id + String(state.call?.state))
  const query = useQuery({
    queryKey: ['call-logs', deviceId, connectionId, lastCall],
    queryFn: trackedQueryFn(connectionId, () => listCallLogs(deviceId, { limit: 50 })),
    enabled: connectionId !== null,
    placeholderData: connectionPlaceholder<Awaited<ReturnType<typeof listCallLogs>>>(connectionId),
  })
  const rows = query.data?.data ?? []

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <p className="text-muted-foreground text-xs">{query.data?.pagination.total ?? 0} calls</p>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="Refresh"
          onClick={() => void query.refetch()}
        >
          <RefreshCw className={cn('size-3', query.isFetching && 'animate-spin')} />
        </Button>
      </div>
      {query.isLoading ? (
        <Loader2 className="text-muted-foreground mx-auto size-5 animate-spin" />
      ) : rows.length === 0 ? (
        <p className="text-muted-foreground py-6 text-center text-sm">No calls stored yet.</p>
      ) : (
        <ul className="divide-y">
          {rows.map((row) => {
            const meta = row.call_metadata
            const outgoing = meta.direction ? meta.direction === 'outgoing' : row.is_from_me
            const failed = isUnsuccessfulCall(meta, row.is_from_me)
            const number = dialableNumber(row.chat_jid) || row.chat_jid
            return (
              <li key={row.id} className="flex flex-col gap-2 py-2.5">
                <div className="flex items-center gap-3">
                  <span
                    className={cn(
                      failed
                        ? 'text-destructive'
                        : outgoing
                          ? 'text-primary'
                          : 'text-muted-foreground',
                    )}
                  >
                    {outgoing ? (
                      <ArrowUpRight className="size-4" />
                    ) : (
                      <ArrowDownLeft className="size-4" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-sm">{number}</p>
                    <p className="text-muted-foreground text-xs">
                      {describeCall(meta, row.is_from_me)} · {formatDate(row.timestamp)}
                    </p>
                  </div>
                  {info?.live_calls && <CallButton target={row.chat_jid} />}
                </div>
                {meta.recording_available && meta.call_id && (
                  <div className="pl-7">
                    <CallRecording deviceId={deviceId} callId={meta.call_id} />
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
