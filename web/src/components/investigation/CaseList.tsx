import { formatRelative } from '@/lib/format'
import type { Case } from '@/lib/types'
import { cn } from '@/lib/utils'
import { outcome } from './outcome'

// The cases as compact rows, newest first. The selected one is shown in the panel next to it.
export default function CaseList({
  cases,
  selectedId,
  onSelect,
}: {
  cases: Case[]
  selectedId: string
  onSelect: (id: string) => void
}) {
  return (
    <ul className="flex flex-col gap-0.5 rounded-xl border bg-card p-1.5 lg:max-h-[calc(100vh-14rem)] lg:overflow-y-auto">
      {cases.map((c) => {
        const { icon: Icon, text, style } = outcome(c)
        const selected = c.id === selectedId
        return (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => onSelect(c.id)}
              aria-current={selected ? 'true' : undefined}
              className={cn(
                'flex w-full items-start gap-3 rounded-lg p-2.5 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50',
                selected && 'bg-accent text-accent-foreground hover:bg-accent',
              )}
            >
              <Icon className={cn('mt-0.5 size-4 shrink-0', style)} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{c.filename || 'Leaked recording'}</p>
                <p className="truncate text-xs text-muted-foreground">{text}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {c.courseTitle && `${c.courseTitle} · `}
                  {c.openedBy && `${c.openedBy} · `}
                  {formatRelative(c.createdAt)}
                </p>
              </div>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
