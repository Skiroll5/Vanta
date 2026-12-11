import { useEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'

const RATES = [0.75, 1, 1.25, 1.5, 2]

// A small popup menu. It is built by hand instead of using a dropdown because
// dropdowns render outside the player and would vanish in fullscreen.
export default function SpeedMenu({
  rate,
  onChange,
  onOpenChange,
}: {
  rate: number
  onChange: (rate: number) => void
  onOpenChange: (open: boolean) => void
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)

  function toggle(next: boolean) {
    setOpen(next)
    onOpenChange(next)
  }

  useEffect(() => {
    if (!open) return
    const close = (e: Event) => {
      if (e.type === 'keydown' && (e as KeyboardEvent).key !== 'Escape') return
      if (e.type === 'pointerdown' && root.current?.contains(e.target as Node)) return
      setOpen(false)
      onOpenChange(false)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open, onOpenChange])

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-label="Playback speed"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => toggle(!open)}
        className="h-9 min-w-10 rounded-md px-2 text-sm font-medium text-white tabular-nums outline-none hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white/70"
      >
        {rate}×
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 bottom-11 w-28 rounded-lg bg-black/90 p-1 text-white shadow-lg ring-1 ring-white/15"
        >
          {RATES.map((r) => (
            <button
              key={r}
              type="button"
              role="menuitemradio"
              aria-checked={r === rate}
              onClick={() => {
                onChange(r)
                toggle(false)
              }}
              className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-sm outline-none hover:bg-white/15 focus-visible:bg-white/15"
            >
              {r === 1 ? 'Normal' : `${r}×`}
              {r === rate && <Check className="size-4" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
