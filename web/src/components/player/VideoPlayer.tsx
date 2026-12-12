import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { AlertTriangle, Loader2, Play, ShieldAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import ControlBar, { type PlayerActions } from './ControlBar'
import WatermarkHud from './WatermarkHud'
import { useCodeCanvas } from './useCodeCanvas'
import { useHls } from './useHls'
import { useTamperGuard } from './useTamperGuard'
import { useVideoState } from './useVideoState'
import { useViewerCode } from './useViewerCode'

const HIDE_AFTER_MS = 2500
const SKIP_SECONDS = 5

// Plays one lecture with our own controls. The <video> is invisible: a canvas shows its picture with this
// viewer's on-screen code drawn into it (useCodeCanvas), and a guard stops playback if the code is hidden
// (useTamperGuard). Elements marked data-player-ui are ours, so the guard lets them cover the code.
export default function VideoPlayer({ videoId }: { videoId: string }) {
  const wrapper = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const hls = useHls(video, `/api/videos/${videoId}/720p.m3u8`)
  const { segment, retry } = hls
  const state = useVideoState(video)
  const viewer = useViewerCode(videoId)
  const codeBox = useCodeCanvas(video, canvas, viewer.code)
  const tampered = useTamperGuard(wrapper, canvas, video, codeBox, !!viewer.code, viewer.reportTampering)
  const failed = hls.failed || viewer.failed
  const ready = !!viewer.code && !tampered // no playback without the code on screen

  const [fullscreen, setFullscreen] = useState(false)
  const [idle, setIdle] = useState(false) // pointer has been still for a while
  const [menuOpen, setMenuOpen] = useState(false)
  const idleTimer = useRef<number>(undefined)

  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement === wrapper.current)
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])

  useEffect(() => () => window.clearTimeout(idleTimer.current), [])

  // Any activity shows the controls; a still pointer hides them again.
  function wake() {
    setIdle(false)
    window.clearTimeout(idleTimer.current)
    idleTimer.current = window.setTimeout(() => setIdle(true), HIDE_AFTER_MS)
  }

  // Keep the keys working after a click: the big play button removes itself, which would drop the
  // focus to the page.
  function focusPlayer() {
    wrapper.current?.focus({ preventScroll: true })
  }

  const actions: PlayerActions = {
    togglePlay() {
      const el = video.current
      if (!el) return
      if (el.paused) {
        if (ready) el.play().catch(() => {}) // rejected if the load was interrupted
      } else el.pause()
    },
    seek(seconds) {
      if (video.current) video.current.currentTime = seconds
    },
    setVolume(volume) {
      const el = video.current
      if (!el) return
      el.volume = volume
      el.muted = volume === 0
    },
    toggleMute() {
      if (video.current) video.current.muted = !video.current.muted
    },
    setRate(rate) {
      if (video.current) video.current.playbackRate = rate
    },
    toggleFullscreen() {
      if (document.fullscreenElement) document.exitFullscreen()
      else wrapper.current?.requestFullscreen()
    },
  }

  function skip(delta: number) {
    const target = state.currentTime + delta
    actions.seek(Math.min(Math.max(target, 0), state.duration))
  }

  function onKeyDown(e: KeyboardEvent) {
    const target = e.target as HTMLElement
    if (target.closest('input, [role="menu"]')) return // the volume slider and menu keep their own keys
    const onButton = target.closest('button') !== null // Space on a button already clicks it
    wake()

    if ((e.key === ' ' && !onButton) || e.key === 'k') actions.togglePlay()
    else if (e.key === 'ArrowLeft') skip(-SKIP_SECONDS)
    else if (e.key === 'ArrowRight') skip(SKIP_SECONDS)
    else if (e.key === 'm') actions.toggleMute()
    else if (e.key === 'f') actions.toggleFullscreen()
    else return
    e.preventDefault()
  }

  const showControls = !state.playing || !idle || menuOpen

  return (
    <div
      ref={wrapper}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onPointerMove={wake}
      onPointerDown={wake}
      onFocus={wake}
      onPointerLeave={() => setIdle(true)}
      onPointerEnter={() => {
        // Keys work while hovering, as long as nothing else has the focus.
        if (document.activeElement === document.body) wrapper.current?.focus({ preventScroll: true })
      }}
      className={`@container relative aspect-video w-full overflow-hidden rounded-xl bg-black outline-none focus-visible:ring-3 focus-visible:ring-ring/60 [&:fullscreen]:rounded-none ${
        showControls ? '' : 'cursor-none'
      }`}
    >
      <video
        ref={video}
        playsInline
        disablePictureInPicture
        disableRemotePlayback
        onPlay={(e) => {
          if (!ready) e.currentTarget.pause() // e.g. started from the keyboard's media keys
        }}
        className="pointer-events-none absolute inset-0 size-full opacity-0"
      />
      <canvas
        ref={canvas}
        onClick={() => {
          actions.togglePlay()
          focusPlayer()
        }}
        onDoubleClick={actions.toggleFullscreen}
        className="absolute inset-0 size-full"
      />

      <WatermarkHud videoId={videoId} segment={segment} />

      {!state.started && !failed && !tampered && (
        <button
          type="button"
          data-player-ui
          disabled={!viewer.code}
          aria-label="Play"
          onClick={() => {
            actions.togglePlay()
            focusPlayer()
          }}
          className="absolute inset-0 m-auto flex size-16 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform outline-none hover:scale-105 focus-visible:ring-3 focus-visible:ring-white/70"
        >
          <Play className="size-7 translate-x-0.5 fill-current" />
        </button>
      )}

      {state.buffering && !failed && (
        <Loader2 className="pointer-events-none absolute inset-0 m-auto size-10 animate-spin text-white/90" aria-label="Buffering" />
      )}

      {tampered && (
        <div
          data-player-ui
          className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/90 p-4 text-center text-white"
        >
          <ShieldAlert className="size-8 text-amber-400" />
          <p className="max-w-sm text-sm">
            Playback stopped: the player was changed and its viewer code was no longer visible. This has been
            recorded. Reload the page to watch again.
          </p>
        </div>
      )}

      {failed && !tampered && (
        <div data-player-ui className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/85 p-4 text-center text-white">
          <AlertTriangle className="size-8 text-amber-400" />
          <p className="text-sm">This lecture cannot be played right now.</p>
          {/* without a viewer code there is nothing to retry here: a reload asks for a new one */}
          <Button variant="secondary" size="sm" onClick={viewer.failed ? () => window.location.reload() : retry}>
            Try again
          </Button>
        </div>
      )}

      {!failed && !tampered && (
        <div
          data-player-ui
          className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent pt-10 transition-opacity duration-200 ${
            showControls ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
        >
          <ControlBar
            state={state}
            actions={actions}
            fullscreen={fullscreen}
            onMenuOpenChange={setMenuOpen}
          />
        </div>
      )}
    </div>
  )
}
