import { useEffect, useState } from 'react'
import { LogoMark } from '@/components/brand/Logo'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'

// Demo HUD: this viewer's watermark code, one A/B cell per segment position, with the cell of the
// segment playing now lit up. Segment k is sent as variant code[k mod 16], so the row repeats every
// 16 segments (32 s). Renders only when the server runs with DEMO_HUD=true (my-code answers 404 otherwise).
//
// A pill in the same glass style as the Secured by Vanta seal the canvas draws (useCodeCanvas). The video under it is
// always dark, so it uses the dark theme's colours (the `dark` class) in either theme. On a narrow player
// (container query, `@container` on the player) the row would crowd the seal, so only the letter of the
// segment playing now is shown; on a wide one (desktop) the cells are a little bigger.
export default function WatermarkHud({ videoId, segment }: { videoId: string; segment: number | null }) {
  const [code, setCode] = useState<number[] | null>(null)

  useEffect(() => {
    api<{ code: number[] }>(`/videos/${videoId}/my-code`)
      .then((r) => setCode(r.code))
      .catch(() => setCode(null))
  }, [videoId])

  if (!code) return null
  const position = segment === null ? null : segment % code.length
  const letters = code.map((bit) => 'AB'[bit])

  return (
    <div
      aria-label={`Your watermark code ${letters.join('')}`}
      className="dark pointer-events-none absolute top-3 left-3 flex h-[26px] items-center gap-1.5 rounded-full border border-white/20 bg-black/40 pr-2 pl-1.5 text-white backdrop-blur-sm"
    >
      <LogoMark size={14} className="text-protected @2xl:size-4" />

      <span className="font-mono text-xs @md:hidden">
        {position === null ? '–' : <span className="text-protected">{letters[position]}</span>}
      </span>

      <div className="hidden gap-px @md:flex">
        {letters.map((letter, i) => (
          <span
            key={i}
            className={cn(
              'flex h-4 w-2.5 items-center justify-center rounded-[2px] font-mono text-[9px] leading-none transition-colors duration-300 @2xl:h-[18px] @2xl:w-3 @2xl:text-[10px]',
              i === position
                ? 'bg-protected font-bold text-protected-soft'
                : letter === 'B'
                  ? 'bg-protected/25 text-protected-foreground'
                  : 'bg-white/10 text-white/55',
            )}
          >
            {letter}
          </span>
        ))}
      </div>
    </div>
  )
}
