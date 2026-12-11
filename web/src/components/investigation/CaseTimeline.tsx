import { Check, Circle, Loader2, X } from 'lucide-react'
import { Progress } from '@/components/ui/progress'
import type { Case } from '@/lib/types'
import { cn } from '@/lib/utils'

type StepState = 'done' | 'active' | 'todo' | 'failed'

const icons = {
  done: <Check className="size-3.5" />,
  active: <Loader2 className="size-3.5 animate-spin" />,
  todo: <Circle className="size-3" />,
  failed: <X className="size-3.5" />,
}

const circleStyles: Record<StepState, string> = {
  done: 'bg-protected text-background',
  active: 'bg-primary text-primary-foreground',
  todo: 'bg-muted text-muted-foreground',
  failed: 'bg-destructive text-white',
}

function Step({ label, state }: { label: string; state: StepState }) {
  return (
    <li className="flex items-center gap-2">
      <span
        className={cn(
          'flex size-5 items-center justify-center rounded-full',
          circleStyles[state],
        )}
      >
        {icons[state]}
      </span>
      <span
        className={cn(
          'text-sm',
          state === 'todo' ? 'text-muted-foreground' : 'font-medium',
        )}
      >
        {label}
      </span>
    </li>
  )
}

// Uploaded -> Analysing (with the worker's stage and a progress bar) -> Result.
export default function CaseTimeline({ c }: { c: Case }) {
  const analysing: StepState =
    c.status === 'failed' ? 'failed' : c.status === 'done' ? 'done' : 'active'
  const hasProgress = c.status === 'processing' && !!c.progressTotal
  const percent = hasProgress ? ((c.progressDone ?? 0) / c.progressTotal!) * 100 : 0

  return (
    <div className="flex flex-col gap-3">
      <ol className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Step label="Uploaded" state="done" />
        <li aria-hidden className="h-px w-5 bg-border" />
        <Step
          label={c.status === 'queued' ? 'Queued' : 'Analysing'}
          state={analysing}
        />
        <li aria-hidden className="h-px w-5 bg-border" />
        <Step label="Result" state="todo" />
      </ol>

      {hasProgress && (
        <div className="flex flex-col gap-1.5">
          <Progress value={percent} />
          <p className="text-xs text-muted-foreground tabular-nums">
            {c.progressStage} · {c.progressDone}/{c.progressTotal}
          </p>
        </div>
      )}

      {c.status === 'failed' && (
        <p role="alert" className="text-sm text-destructive">
          {c.error || 'The analysis failed.'}
        </p>
      )}
    </div>
  )
}
