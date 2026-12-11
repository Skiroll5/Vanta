import { CircleHelp, ShieldCheck } from 'lucide-react'
import UserAvatar from '@/components/common/UserAvatar'
import RoleBadge from '@/components/users/RoleBadge'
import type { Verdict } from '@/lib/types'
import { formatDate } from '@/lib/format'
import CaseEvidence from './CaseEvidence'

function Inconclusive({ v }: { v: Verdict }) {
  return (
    <div className="flex gap-3 rounded-lg bg-muted/60 p-4">
      <CircleHelp className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
      <div>
        <p className="font-medium">Inconclusive</p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {v.reason ?? 'Not enough evidence to name one account.'}
        </p>
      </div>
    </div>
  )
}

function Identified({ v }: { v: Verdict }) {
  // Cases analysed before `person` existed only have the "email (role)" text.
  const name = v.person?.name ?? v.student ?? 'Unknown account'
  const facts = [
    v.match && `${v.match[0]}/${v.match[1]} watermark positions match`,
    v.videos?.length && `Lecture: ${v.videos.join(', ')}`,
    v.first_seen && `First streamed ${formatDate(v.first_seen)}`,
  ].filter(Boolean)

  return (
    <div className="rounded-lg border border-protected/30 bg-protected-soft p-4">
      <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-protected-foreground uppercase">
        <ShieldCheck className="size-4" />
        Identified
      </div>

      <div className="mt-3 flex items-center gap-3">
        <UserAvatar name={name} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate font-semibold">{name}</span>
            {v.person && <RoleBadge role={v.person.role} />}
          </div>
          {v.person && (
            <p className="truncate text-sm text-muted-foreground">
              {v.person.email}
            </p>
          )}
        </div>
        {/* With one candidate the probability is 1 by construction, so it would say nothing:
            the evidence is then the match count alone. */}
        {v.shortlist?.length === 1 ? (
          <p className="max-w-36 text-right text-xs text-muted-foreground">
            The only account that streamed this lecture
          </p>
        ) : v.posterior !== undefined && (
          <div className="text-right">
            <p className="text-2xl leading-none font-semibold text-protected-foreground tabular-nums">
              {(v.posterior * 100).toFixed(1)}%
            </p>
            <p className="mt-1 text-xs text-muted-foreground">confidence</p>
          </div>
        )}
      </div>

      {facts.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1 text-sm text-muted-foreground">
          {facts.map((fact) => (
            <li key={String(fact)}>{fact}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function CaseResult({ v }: { v: Verdict }) {
  return (
    <div className="flex flex-col gap-4">
      {v.verdict === 'IDENTIFIED' ? <Identified v={v} /> : <Inconclusive v={v} />}
      <CaseEvidence v={v} />
    </div>
  )
}
