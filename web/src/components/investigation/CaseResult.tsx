import { CircleHelp, ShieldCheck } from 'lucide-react'
import UserAvatar from '@/components/common/UserAvatar'
import RoleBadge from '@/components/users/RoleBadge'
import { formatDate } from '@/lib/format'
import type { Verdict } from '@/lib/types'
import CaseEvidence from './CaseEvidence'

function Inconclusive({ v }: { v: Verdict }) {
  return (
    <div className="flex gap-3">
      <CircleHelp className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
      <div>
        <p className="font-medium">Nobody could be named</p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {v.reason ?? 'There is not enough evidence to name one account.'}
        </p>
      </div>
    </div>
  )
}

// One labelled number or fact in the grid under the person.
function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-lg bg-muted/50 px-3 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="truncate text-sm font-medium tabular-nums">{value}</dd>
    </div>
  )
}

function Identified({ v }: { v: Verdict }) {
  // Cases analysed before `person` existed only have the "email (role)" text.
  const name = v.person?.name ?? v.student ?? 'Unknown account'
  // With one candidate the probability is 1 by construction, so it says nothing: say why instead.
  const confidence =
    v.shortlist?.length === 1
      ? 'Only viewer'
      : v.posterior !== undefined
        ? `${(v.posterior * 100).toFixed(1)}%`
        : undefined
  const facts = [
    v.match && { label: 'Watermark match', value: `${v.match[0]} of ${v.match[1]} positions` },
    confidence && { label: 'Confidence', value: confidence },
    v.videos?.length && { label: 'Lecture', value: v.videos.join(', ') },
    v.first_seen && { label: 'First streamed', value: formatDate(v.first_seen) },
  ].filter((f): f is { label: string; value: string } => !!f)

  return (
    <div className="flex flex-col gap-4">
      <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-protected-foreground uppercase">
        <ShieldCheck className="size-4" />
        Leaked from this account
      </p>
      <div className="flex items-center gap-3">
        <UserAvatar name={name} size="lg" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate font-semibold">{name}</span>
            {v.person && <RoleBadge role={v.person.role} />}
          </div>
          {v.person && <p className="truncate text-sm text-muted-foreground">{v.person.email}</p>}
        </div>
      </div>
      {facts.length > 0 && (
        <dl className="grid grid-cols-2 gap-2 xl:grid-cols-4">
          {facts.map((f) => (
            <Fact key={f.label} {...f} />
          ))}
        </dl>
      )}
    </div>
  )
}

export default function CaseResult({ v }: { v: Verdict }) {
  return (
    <div className="flex flex-col gap-5">
      {v.verdict === 'IDENTIFIED' ? <Identified v={v} /> : <Inconclusive v={v} />}
      <CaseEvidence v={v} />
    </div>
  )
}
