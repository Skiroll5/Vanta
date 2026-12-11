import { useEffect, useState } from 'react'
import { api } from '@/lib/api'

// Demo HUD: shows which watermark variant the current segment is. Renders only
// when the server runs with DEMO_HUD=true (my-code answers 404 otherwise).
export default function DemoBadge({
  videoId,
  segment,
}: {
  videoId: string
  segment: number | null
}) {
  const [code, setCode] = useState<number[] | null>(null)

  useEffect(() => {
    api<{ code: number[] }>(`/videos/${videoId}/my-code`)
      .then((r) => setCode(r.code))
      .catch(() => setCode(null))
  }, [videoId])

  if (!code) return null
  return (
    <span className="pointer-events-none absolute top-3 left-3 rounded-md bg-black/60 px-2 py-1 font-mono text-xs text-white">
      {segment === null
        ? 'Waiting for playback'
        : `Segment ${segment} · variant ${'AB'[code[segment % code.length]]}`}
    </span>
  )
}
