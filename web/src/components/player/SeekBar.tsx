import { useRef, useState, type PointerEvent } from 'react'
import { formatDuration } from '@/lib/format'

// Progress bar with the buffered range, a hover time and drag-to-seek.
export default function SeekBar({
  currentTime,
  duration,
  bufferedEnd,
  onSeek,
}: {
  currentTime: number
  duration: number
  bufferedEnd: number
  onSeek: (seconds: number) => void
}) {
  const bar = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<number | null>(null) // fraction under the pointer
  const [drag, setDrag] = useState<number | null>(null) // fraction while dragging

  function fractionAt(e: PointerEvent) {
    const rect = bar.current!.getBoundingClientRect()
    return Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width))
  }

  function onPointerDown(e: PointerEvent) {
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag(fractionAt(e))
  }

  function onPointerMove(e: PointerEvent) {
    const fraction = fractionAt(e)
    setHover(fraction)
    if (drag !== null) setDrag(fraction)
  }

  // Seek once on release: seeking on every move would flood the stream.
  function onPointerUp(e: PointerEvent) {
    if (drag !== null) onSeek(fractionAt(e) * duration)
    setDrag(null)
  }

  const played = duration ? (drag ?? currentTime / duration) : 0
  const buffered = duration ? bufferedEnd / duration : 0

  return (
    <div
      ref={bar}
      role="slider"
      tabIndex={0}
      aria-label="Seek"
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(currentTime)}
      aria-valuetext={`${formatDuration(currentTime)} of ${formatDuration(duration)}`}
      className="group/seek relative flex h-5 cursor-pointer touch-none items-center outline-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={() => setHover(null)}
    >
      <div className="relative h-1 w-full rounded-full bg-white/25 transition-all group-hover/seek:h-1.5 group-focus-visible/seek:h-1.5">
        <div className="absolute inset-y-0 left-0 rounded-full bg-white/35" style={{ width: `${buffered * 100}%` }} />
        <div className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: `${played * 100}%` }}>
          <span className="absolute top-1/2 right-0 size-3 translate-x-1/2 -translate-y-1/2 scale-0 rounded-full bg-white shadow transition-transform group-hover/seek:scale-100 group-focus-visible/seek:scale-100" />
        </div>
      </div>
      {hover !== null && duration > 0 && (
        <span
          className="pointer-events-none absolute bottom-6 -translate-x-1/2 rounded bg-black/80 px-1.5 py-0.5 text-xs text-white tabular-nums"
          style={{ left: `${hover * 100}%` }}
        >
          {formatDuration(hover * duration)}
        </span>
      )}
    </div>
  )
}
