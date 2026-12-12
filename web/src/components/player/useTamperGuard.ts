import { useEffect, useRef, useState, type RefObject } from 'react'
import type { CodeBox } from './useCodeCanvas'

const CHECK_EVERY_MS = 1000
// Captured when the page loads: if they are swapped later (from the devtools console), the code may no
// longer be drawn even though the canvas looks fine.
const fillText = CanvasRenderingContext2D.prototype.fillText
const drawImage = CanvasRenderingContext2D.prototype.drawImage

// Watches that the viewer code stays on screen: the canvas is in place, visible and full size, nothing
// inside the player covers the code, the bare <video> stays hidden (also from picture-in-picture), and the
// drawing functions are the browser's own. When one fails, playback stops and the reason is returned (and reported).
//
// This raises the bar, it is not a lock: whoever controls the browser can also switch this check off. But
// it catches the easy ways (devtools, an extension's CSS), and a report is kept with the session.
export function useTamperGuard(
  wrapper: RefObject<HTMLElement | null>,
  canvas: RefObject<HTMLCanvasElement | null>,
  video: RefObject<HTMLVideoElement | null>,
  box: RefObject<CodeBox | null>,
  active: boolean,
  onTamper: (reason: string) => void,
) {
  const [reason, setReason] = useState<string | null>(null)
  const report = useRef(onTamper) // the latest callback, without restarting the guard when it changes
  useEffect(() => {
    report.current = onTamper
  })

  useEffect(() => {
    if (!active) return
    let found: string | null = null

    function fail(why: string) {
      if (found) return
      found = why
      video.current?.pause()
      setReason(why)
      report.current(why)
    }

    function check() {
      const w = wrapper.current
      const c = canvas.current
      const v = video.current
      if (!w || !c || !v) return
      if (!c.isConnected || !w.contains(c) || !w.contains(v)) return fail('player removed')
      if (fillText !== CanvasRenderingContext2D.prototype.fillText
        || drawImage !== CanvasRenderingContext2D.prototype.drawImage) return fail('drawing changed')
      if (document.pictureInPictureElement === v) return fail('picture-in-picture')

      const cs = getComputedStyle(c)
      if (cs.display === 'none' || cs.visibility !== 'visible' || Number(cs.opacity) < 0.95) {
        return fail('code hidden')
      }
      const outer = w.getBoundingClientRect()
      const rect = c.getBoundingClientRect()
      if (rect.width < outer.width * 0.9 || rect.height < outer.height * 0.9) return fail('code hidden')
      if (Number(getComputedStyle(v).opacity) > 0.05) return fail('video shown') // over or instead of the canvas

      // What is on top at the middle of the code. Inside the player only the canvas or our own controls
      // may be: anything else there was put in by hand. Outside it, the page's own header (when the page is
      // scrolled), menus and notifications cover the player too, and cannot be told from a deliberate cover,
      // so they do not count.
      const b = box.current
      if (b && rect.width > 0) {
        const ratio = c.width / rect.width
        const x = rect.left + (b.x + b.w / 2) / ratio
        const y = rect.top + (b.y + b.h / 2) / ratio
        const top = x >= 0 && y >= 0 && x < innerWidth && y < innerHeight ? document.elementFromPoint(x, y) : c
        if (top && top !== c && w.contains(top) && !top.closest('[data-player-ui]')) return fail('code covered')
      }
    }

    // a change to the canvas's or the video's style or classes is checked at once, not a second later
    const observer = new MutationObserver(check)
    for (const el of [canvas.current, video.current]) {
      if (el) observer.observe(el, { attributes: true, attributeFilter: ['style', 'class', 'hidden'] })
    }
    const onPip = () => fail('picture-in-picture')
    const watched = video.current
    watched?.addEventListener('enterpictureinpicture', onPip)
    const timer = window.setInterval(check, CHECK_EVERY_MS)
    check()
    return () => {
      window.clearInterval(timer)
      observer.disconnect()
      watched?.removeEventListener('enterpictureinpicture', onPip)
    }
  }, [wrapper, canvas, video, box, active])

  return reason
}
