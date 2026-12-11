import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { Verdict } from '@/lib/types'
import { cn } from '@/lib/utils'

const percent = (p: number) => `${(p * 100).toFixed(1)}%`

// The numbers behind a verdict, hidden until asked for.
export default function CaseEvidence({ v }: { v: Verdict }) {
  const [open, setOpen] = useState(false)
  const { shortlist, clock } = v
  if (!shortlist && !clock) return null

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex items-center gap-1 rounded-md text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ChevronDown
          className={cn('size-4 transition-transform', open && 'rotate-180')}
        />
        Evidence
      </button>

      {open && (
        <div className="mt-3 flex flex-col gap-4 text-sm">
          {shortlist && (
            <div className="flex flex-col gap-2">
              <p className="text-xs font-medium text-muted-foreground">
                Candidates, most likely first
              </p>
              {shortlist.map(([who, p], i) => (
                <div
                  key={who}
                  className="grid grid-cols-[minmax(0,1fr)_5rem_3.5rem] items-center gap-3"
                >
                  <span className="truncate">{who}</span>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn(
                        'h-full rounded-full',
                        i === 0 ? 'bg-protected' : 'bg-muted-foreground/40',
                      )}
                      style={{ width: `${p * 100}%` }}
                    />
                  </div>
                  <span className="text-right text-muted-foreground tabular-nums">
                    {percent(p)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {clock && (
            <p className="text-muted-foreground">
              <span className="font-medium text-foreground">Clock fit </span>
              {clock.locked
                ? `${clock.rate}× speed, ${clock.offset} s offset, ${clock.matches}/${clock.windows} windows`
                : 'not locked (the recording is too short or too damaged)'}
              {v.tag !== undefined && ` · video tag ${v.tag}`}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
