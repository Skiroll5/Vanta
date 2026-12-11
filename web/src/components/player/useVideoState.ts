import { useEffect, useState, type RefObject } from 'react'

export type VideoState = {
  playing: boolean
  started: boolean // has played at least once
  buffering: boolean // wants to play but has no data yet
  currentTime: number
  duration: number
  bufferedEnd: number // end of the buffered range around currentTime
  volume: number
  muted: boolean
  rate: number
}

const initial: VideoState = {
  playing: false,
  started: false,
  buffering: false,
  currentTime: 0,
  duration: 0,
  bufferedEnd: 0,
  volume: 1,
  muted: false,
  rate: 1,
}

const EVENTS = [
  'play', 'pause', 'playing', 'waiting', 'canplay', 'seeking', 'seeked',
  'timeupdate', 'durationchange', 'progress', 'volumechange', 'ratechange', 'ended',
]

function read(el: HTMLVideoElement): VideoState {
  let bufferedEnd = 0
  for (let i = 0; i < el.buffered.length; i++) {
    if (el.buffered.start(i) <= el.currentTime && el.currentTime <= el.buffered.end(i)) {
      bufferedEnd = el.buffered.end(i)
    }
  }
  return {
    playing: !el.paused && !el.ended,
    started: el.played.length > 0,
    buffering: !el.paused && el.readyState < HTMLMediaElement.HAVE_FUTURE_DATA,
    currentTime: el.currentTime,
    duration: Number.isFinite(el.duration) ? el.duration : 0,
    bufferedEnd,
    volume: el.volume,
    muted: el.muted,
    rate: el.playbackRate,
  }
}

// Mirrors the <video> element's state into React so the controls can render it.
export function useVideoState(video: RefObject<HTMLVideoElement | null>) {
  const [state, setState] = useState(initial)

  useEffect(() => {
    const el = video.current
    if (!el) return
    const sync = () => setState(read(el))
    EVENTS.forEach((name) => el.addEventListener(name, sync))
    return () => EVENTS.forEach((name) => el.removeEventListener(name, sync))
  }, [video])

  return state
}
