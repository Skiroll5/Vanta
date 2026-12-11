import { useEffect, useState, type RefObject } from 'react'
import Hls from 'hls.js'

// Connects the <video> to an HLS playlist. The playlist and segment URLs are
// the same for everyone; the server decides which watermark variant of each
// segment this user gets. Cookies go along because the URL is same-origin.
export function useHls(video: RefObject<HTMLVideoElement | null>, src: string) {
  const [segment, setSegment] = useState<number | null>(null) // segment playing now
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const el = video.current
    if (!el) return

    if (!Hls.isSupported()) {
      // Safari plays HLS natively.
      const onError = () => setFailed(true)
      el.addEventListener('error', onError)
      el.setAttribute('src', src)
      return () => el.removeEventListener('error', onError)
    }

    const hls = new Hls()
    hls.loadSource(src)
    hls.attachMedia(el)
    hls.on(Hls.Events.FRAG_CHANGED, (_, data) => setSegment(data.frag.sn as number))
    hls.on(Hls.Events.ERROR, (_, data) => {
      if (data.fatal) setFailed(true)
    })
    return () => hls.destroy()
  }, [video, src, attempt])

  function retry() {
    setFailed(false)
    setAttempt((n) => n + 1)
  }

  return { segment, failed, retry }
}
