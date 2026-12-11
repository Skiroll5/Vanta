import type { ReactNode } from 'react'
import { Maximize, Minimize, Pause, Play, Volume1, Volume2, VolumeX } from 'lucide-react'
import { formatDuration } from '@/lib/format'
import SeekBar from './SeekBar'
import SpeedMenu from './SpeedMenu'
import type { VideoState } from './useVideoState'

export type PlayerActions = {
  togglePlay: () => void
  seek: (seconds: number) => void
  setVolume: (volume: number) => void
  toggleMute: () => void
  setRate: (rate: number) => void
  toggleFullscreen: () => void
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex size-9 items-center justify-center rounded-md text-white outline-none hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white/70 [&_svg]:size-5"
    >
      {children}
    </button>
  )
}

// The bar along the bottom of the player: seek bar on top, buttons below.
export default function ControlBar({
  state,
  actions,
  fullscreen,
  onMenuOpenChange,
}: {
  state: VideoState
  actions: PlayerActions
  fullscreen: boolean
  onMenuOpenChange: (open: boolean) => void
}) {
  const silent = state.muted || state.volume === 0
  const VolumeIcon = silent ? VolumeX : state.volume < 0.5 ? Volume1 : Volume2

  return (
    <div className="px-3 pb-2">
      <SeekBar
        currentTime={state.currentTime}
        duration={state.duration}
        bufferedEnd={state.bufferedEnd}
        onSeek={actions.seek}
      />
      <div className="flex items-center gap-1">
        <IconButton label={state.playing ? 'Pause (k)' : 'Play (k)'} onClick={actions.togglePlay}>
          {state.playing ? <Pause className="fill-current" /> : <Play className="fill-current" />}
        </IconButton>

        <IconButton label={silent ? 'Unmute (m)' : 'Mute (m)'} onClick={actions.toggleMute}>
          <VolumeIcon />
        </IconButton>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={silent ? 0 : state.volume}
          onChange={(e) => actions.setVolume(Number(e.target.value))}
          aria-label="Volume"
          className="hidden h-1 w-20 cursor-pointer accent-white sm:block"
        />

        <span className="ml-2 text-xs text-white tabular-nums sm:text-sm">
          {formatDuration(state.currentTime)} / {formatDuration(state.duration)}
        </span>

        <div className="ml-auto flex items-center gap-1">
          <SpeedMenu rate={state.rate} onChange={actions.setRate} onOpenChange={onMenuOpenChange} />
          <IconButton label={fullscreen ? 'Exit fullscreen (f)' : 'Fullscreen (f)'} onClick={actions.toggleFullscreen}>
            {fullscreen ? <Minimize /> : <Maximize />}
          </IconButton>
        </div>
      </div>
    </div>
  )
}
