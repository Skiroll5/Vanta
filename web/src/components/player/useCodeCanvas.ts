import { useEffect, useRef, type RefObject } from 'react'
import { formatViewerCode } from './useViewerCode'

const STAY_MIN_MS = 3 * 60_000 // the seal stays in one corner for 3 to 5 minutes, then fades over to
const STAY_MAX_MS = 5 * 60_000 // another, so no single crop keeps it out of a whole lecture
const FADE_MS = 800
const OPACITY = 0.7 // the whole seal
const TEXT_HEIGHT = 0.02 // of the picture's height: about 22 px on a 1080p screen
const TEAL = '#3fcfbf' // --protected in the dark theme (the video is always dark)
const LABEL = 'Secured by Vanta'
// in CSS pixels: the gap to the picture's edge, the demo HUD at the top left (WatermarkHud, 12 + 26 px),
// and the control bar at the bottom, which the seal stays above
const MARGIN = 12
const BELOW_HUD = 46
const ABOVE_CONTROLS = 64

type Corner = 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left'
const CORNERS: Corner[] = ['top-right', 'top-left', 'bottom-right', 'bottom-left']

// Where the seal is now, in canvas pixels (the tamper guard checks nothing covers it).
export type CodeBox = { x: number; y: number; w: number; h: number }

// Draws the lecture into the canvas frame by frame, and into the same pixels the Secured by Vanta seal
// with this viewer's code ("Secured by Vanta · K7Q-M4XP"). The seal sits still in a corner of the picture
// (not on the black bars around it, which a camera would leave out) and now and then fades over to another
// corner. The <video> itself stays invisible, so there is no separate element with the code to delete:
// hiding the code means changing how the page draws, which the tamper guard watches for.
export function useCodeCanvas(
  video: RefObject<HTMLVideoElement | null>,
  canvas: RefObject<HTMLCanvasElement | null>,
  code: string | null,
) {
  const box = useRef<CodeBox | null>(null)

  useEffect(() => {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx || !code) return
    const text = formatViewerCode(code)
    const mark = logoMark()
    let corner: Corner = 'top-right' // where the seal has always been; then a random other corner
    let shownAt = performance.now()
    let stay = randomBetween(STAY_MIN_MS, STAY_MAX_MS)
    let frame = 0

    function draw(now: number) {
      frame = requestAnimationFrame(draw)
      if (!el || !ctx) return
      // the canvas keeps the size it is shown at (fullscreen too), in device pixels for a sharp code
      const ratio = window.devicePixelRatio || 1
      const w = Math.round(el.clientWidth * ratio)
      const h = Math.round(el.clientHeight * ratio)
      if (el.width !== w || el.height !== h) {
        el.width = w
        el.height = h
      }
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, w, h)

      // the picture, letterboxed like object-fit: contain (16:9 before the video has loaded)
      const v = video.current
      const vw = v?.videoWidth || 16
      const vh = v?.videoHeight || 9
      const scale = Math.min(w / vw, h / vh)
      const pic = { x: (w - vw * scale) / 2, y: (h - vh * scale) / 2, w: vw * scale, h: vh * scale }
      const playing = v && v.readyState >= 2
      if (playing) ctx.drawImage(v, pic.x, pic.y, pic.w, pic.h)

      if (now - shownAt > stay) {
        const others = CORNERS.filter((c) => c !== corner)
        corner = others[Math.floor(Math.random() * others.length)]
        shownAt = now
        stay = randomBetween(STAY_MIN_MS, STAY_MAX_MS)
      }
      const age = now - shownAt
      const fade = Math.max(0, Math.min(1, age / FADE_MS, (stay - age) / FADE_MS)) // in, still, out

      // the seal's parts, all scaled from the text size: [mark] Secured by Vanta · K7Q-M4XP
      const size = Math.max(11 * ratio, pic.h * TEXT_HEIGHT)
      const labelFont = `500 ${size}px "Geist Variable", ui-sans-serif, system-ui, sans-serif`
      const codeFont = `600 ${size}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`
      ctx.font = labelFont
      const labelW = ctx.measureText(`${LABEL}  ·  `).width
      ctx.font = codeFont
      const codeW = ctx.measureText(text).width
      const sealH = Math.round(size * 1.9)
      const icon = size * 1.2
      const padL = size * 0.5
      const gap = size * 0.45
      const sealW = Math.round(padL + icon + gap + labelW + codeW + size * 0.8)

      // in whole pixels, so the text (which browsers snap to the pixel grid) lines up with the seal
      const m = MARGIN * ratio
      const left = corner.endsWith('left')
      const top = corner.startsWith('top')
      const x = Math.round(left ? pic.x + m : pic.x + pic.w - m - sealW)
      const y = Math.round(top
        ? Math.max(pic.y + m, left ? BELOW_HUD * ratio : m)
        : Math.min(pic.y + pic.h, h - ABOVE_CONTROLS * ratio) - m - sealH)

      ctx.save()
      ctx.globalAlpha = OPACITY * fade
      ctx.beginPath()
      ctx.roundRect(x, y, sealW, sealH, sealH / 2)
      ctx.save()
      ctx.clip()
      if (playing) {
        // frosted glass: the picture under the seal, blurred (browsers without canvas filters skip this)
        ctx.filter = `blur(${size * 0.35}px)`
        ctx.drawImage(v, pic.x, pic.y, pic.w, pic.h)
        ctx.filter = 'none'
      }
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)'
      ctx.fill()
      ctx.restore()
      ctx.lineWidth = Math.max(1, ratio)
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)'
      ctx.stroke()
      ctx.drawImage(mark, Math.round(x + padL), Math.round(y + (sealH - icon) / 2), icon, icon)
      ctx.textBaseline = 'middle'
      const textX = Math.round(x + padL + icon + gap)
      const textY = Math.round(y + sealH / 2 + size * 0.04)
      ctx.font = labelFont
      ctx.fillStyle = 'rgba(255, 255, 255, 0.8)'
      ctx.fillText(`${LABEL}  ·  `, textX, textY)
      ctx.font = codeFont
      ctx.fillStyle = '#fff'
      ctx.fillText(text, Math.round(textX + labelW), textY)
      ctx.restore()
      box.current = { x, y, w: sealW, h: sealH }
    }

    frame = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(frame)
      box.current = null
    }
  }, [video, canvas, code])

  return box
}

// The Vanta mark (components/brand/Logo.tsx: a shield cut by a "V", its right stroke half cut out),
// drawn once into a small canvas so each frame only copies it.
function logoMark() {
  const mark = document.createElement('canvas')
  mark.width = mark.height = 96
  const ctx = mark.getContext('2d')
  if (!ctx) return mark
  ctx.scale(3, 3) // the mark's own 32 x 32 grid
  ctx.fillStyle = TEAL
  ctx.fill(new Path2D('M16 2 28 6.5V15c0 7.5-5.5 12.5-12 15C9.5 27.5 4 22.5 4 15V6.5L16 2Z'))
  ctx.globalCompositeOperation = 'destination-out' // cut the V out of the shield
  ctx.lineWidth = 3.2
  ctx.lineCap = 'round'
  ctx.stroke(new Path2D('M10.5 11.5 16 21.5'))
  ctx.globalAlpha = 0.55
  ctx.stroke(new Path2D('M21.5 11.5 16 21.5'))
  return mark
}

function randomBetween(min: number, max: number) {
  return min + Math.random() * (max - min)
}
