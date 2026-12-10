import { useEffect, useRef, useState } from 'react'
import Hls from 'hls.js'
import { api } from '@/lib/api'

// Plays one video. The playlist and segment URLs are the same for every user;
// the server decides which watermark variant of each segment this user gets.
export default function VideoPlayer({ videoId }: { videoId: string }) {
  const video = useRef<HTMLVideoElement>(null)
  const [segment, setSegment] = useState<number | null>(null)
  const [code, setCode] = useState<number[] | null>(null)
  const src = `/api/videos/${videoId}/720p.m3u8`

  useEffect(() => {
    const el = video.current
    if (!el) return
    if (!Hls.isSupported()) {
      el.src = src // Safari plays HLS natively
      return
    }
    const hls = new Hls()
    hls.loadSource(src) // cookies go along automatically: same origin
    hls.attachMedia(el)
    // sn = number of the segment being played now
    hls.on(Hls.Events.FRAG_CHANGED, (_, data) => setSegment(data.frag.sn as number))
    return () => hls.destroy()
  }, [src])

  // Demo HUD: answers only when the server runs with DEMO_HUD=true (404 otherwise).
  useEffect(() => {
    api<{ code: number[] }>(`/videos/${videoId}/my-code`)
      .then((r) => setCode(r.code))
      .catch(() => setCode(null))
  }, [videoId])

  return (
    <div className="flex flex-col gap-2">
      <video ref={video} controls className="w-full rounded-lg bg-black" />
      {code && (
        <p className="text-sm text-muted-foreground">
          {segment === null
            ? 'Segment: waiting for playback'
            : `Segment ${segment} -> variant ${'AB'[code[segment % code.length]]}`}
        </p>
      )}
    </div>
  )
}
