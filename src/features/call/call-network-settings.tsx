import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { parseIceServers, useCallIce } from './ice-settings'

const EXAMPLE = `[{"urls": ["turn:turn.example.com:3478?transport=udp", "turns:turn.example.com:5349?transport=tcp"],
  "username": "…", "credential": "…"}]`

/**
 * Optional TURN relay for testing calls when the browser and gowa cannot reach each
 * other directly (gowa behind an HTTP-only tunnel, no open ports). Stored only in this
 * browser.
 */
export function CallNetworkSettings() {
  const { serversJson, relayOnly, sendToGowa, setServersJson, setRelayOnly, setSendToGowa } =
    useCallIce()
  const parsed = parseIceServers(serversJson)
  const count = parsed.servers?.length ?? 0

  return (
    <details className="rounded-md border px-3 py-2 text-sm">
      <summary className="cursor-pointer select-none">
        Network (TURN relay)
        {count > 0 &&
          ` · ${count} server${count > 1 ? 's' : ''}${relayOnly ? ' · relay only' : ''}`}
      </summary>
      <div className="mt-3 flex flex-col gap-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor="call-ice-servers">ICE servers (JSON, optional)</Label>
          <Textarea
            id="call-ice-servers"
            className="min-h-24 font-mono text-xs"
            placeholder={EXAMPLE}
            spellCheck={false}
            autoComplete="off"
            value={serversJson}
            onChange={(event) => setServersJson(event.target.value)}
          />
          {parsed.error && <p className="text-destructive text-xs">{parsed.error}</p>}
        </div>
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="call-ice-relay">Relay only (no direct connection)</Label>
          <Switch id="call-ice-relay" checked={relayOnly} onCheckedChange={setRelayOnly} />
        </div>
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="call-ice-gowa">Also use these servers on gowa's side</Label>
          <Switch id="call-ice-gowa" checked={sendToGowa} onCheckedChange={setSendToGowa} />
        </div>
        <p className="text-muted-foreground text-xs">
          Use short-lived TURN credentials. They stay in this browser and are sent to gowa only when
          the switch above is on; gowa never logs or returns them.
        </p>
      </div>
    </details>
  )
}
