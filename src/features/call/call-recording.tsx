import { useEffect, useState } from 'react'
import { Download, Loader2, Play } from 'lucide-react'
import { downloadCallRecording } from '@/api/call'
import { Button } from '@/components/ui/button'
import { toApiError } from '@/lib/api-error'

/** Loads a call recording on demand and plays it inline, with WAV downloads. */
export function CallRecording({ deviceId, callId }: { deviceId: string; callId: string }) {
  const [url, setUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url])

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      setUrl(URL.createObjectURL(await downloadCallRecording(deviceId, callId)))
    } catch (err) {
      setError(toApiError(err).message)
    } finally {
      setLoading(false)
    }
  }

  const saveMono = async () => {
    try {
      const blob = await downloadCallRecording(deviceId, callId, 'mono')
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = `${callId}-mono.wav`
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
    } catch (err) {
      setError(toApiError(err).message)
    }
  }

  if (!url) {
    return (
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
          {loading ? <Loader2 className="size-3.5 animate-spin" /> : <Play className="size-3.5" />}
          Recording
        </Button>
        {error && <span className="text-destructive text-xs">{error}</span>}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-1">
      <audio controls src={url} className="h-8 w-full max-w-xs" autoPlay />
      <div className="flex gap-3 text-xs">
        <a
          href={url}
          download={`${callId}.wav`}
          className="text-primary inline-flex items-center gap-1"
        >
          <Download className="size-3" /> Stereo WAV (left: you · right: contact)
        </a>
        <button type="button" className="text-primary" onClick={() => void saveMono()}>
          Mono mix
        </button>
      </div>
      {error && <span className="text-destructive text-xs">{error}</span>}
    </div>
  )
}
