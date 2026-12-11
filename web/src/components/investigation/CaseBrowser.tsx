import { useSearchParams } from 'react-router'
import type { Case } from '@/lib/types'
import CaseDetail from './CaseDetail'
import CaseList from './CaseList'

// The cases as a list with the selected one beside it (below it on small screens).
// The selection is kept in the URL (?case=<id>), so a link can open one case; by default the newest.
export default function CaseBrowser({ cases }: { cases: Case[] }) {
  const [params, setParams] = useSearchParams()
  const current = cases.find((c) => c.id === params.get('case')) ?? cases[0]
  if (!current) return null

  function select(id: string) {
    setParams(
      (p) => {
        p.set('case', id)
        return p
      },
      { replace: true },
    )
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
      <CaseList cases={cases} selectedId={current.id} onSelect={select} />
      <CaseDetail c={current} />
    </div>
  )
}
