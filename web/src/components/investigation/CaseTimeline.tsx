import { Check, Circle, Loader2, X } from 'lucide-react'
import { Progress } from '@/components/ui/progress'
import { type Stage, useJobProgress } from '@/lib/progress'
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

// The analysis stages in order, with the share of the bar each one fills (roughly its share of the time).
const STAGES: Record<string, Stage> = {
  start: { label: 'Starting the GPU', from: 0, to: 12 },
  download: { label: 'Fetching the recording', from: 12, to: 18, bytes: true },
  video: { label: 'Reading the picture', from: 18, to: 88, count: 'windows' },
  audio: { label: 'Reading the sound', from: 88, to: 96 },
  score: { label: 'Weighing the evidence', from: 96, to: 100 },
}

// Uploaded -> Analysing (with the worker's stage and a progress bar) -> Result.
export default function CaseTimeline({ c }: { c: Case }) {
  const analysing: StepState =
    c.status === 'failed' ? 'failed' : c.status === 'done' ? 'done' : 'active'
  const hasProgress = c.status === 'processing'
  const { percent, text } = useJobProgress(STAGES, c.progressStage, c.progressDone, c.progressTotal)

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
            {text} · {Math.round(percent)}%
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
