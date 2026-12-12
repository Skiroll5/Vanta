import { useState } from 'react'
import { Loader2, SearchX, ShieldCheck, Telescope } from 'lucide-react'
import CaseBrowser from '@/components/investigation/CaseBrowser'
import CodeLookup from '@/components/investigation/CodeLookup'
import NewInvestigationDialog from '@/components/investigation/NewInvestigationDialog'
import { isRunning, useCases } from '@/components/investigation/useCases'
import EmptyState from '@/components/common/EmptyState'
import PageHeader from '@/components/common/PageHeader'
import StatCard from '@/components/common/StatCard'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { Case } from '@/lib/types'

const isIdentified = (c: Case) => c.verdict?.verdict === 'IDENTIFIED'
const isInconclusive = (c: Case) => c.verdict?.verdict === 'INCONCLUSIVE'

const filters = {
  all: { label: 'All', test: () => true },
  identified: { label: 'Identified', test: isIdentified },
  inconclusive: { label: 'Inconclusive', test: isInconclusive },
  running: { label: 'In progress', test: isRunning },
}
type Filter = keyof typeof filters

export default function Investigations() {
  const { cases, error, reload } = useCases('/cases')
  const [filter, setFilter] = useState<Filter>('all')

  const visible = cases?.filter(filters[filter].test)

  return (
    <>
      <PageHeader
        title="Investigations"
        description="Trace leaked recordings back to the account that streamed them."
        actions={<NewInvestigationDialog onCreated={reload} />}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Investigations" value={cases?.length} icon={Telescope} />
        <StatCard
          label="Identified"
          value={cases?.filter(isIdentified).length}
          icon={ShieldCheck}
        />
        <StatCard
          label="In progress"
          value={cases?.filter(isRunning).length}
          icon={Loader2}
        />
      </div>

      <CodeLookup />

      {error && <p className="text-sm text-destructive">{error}</p>}
      {!cases && !error && (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-32 w-full rounded-xl" />
          <Skeleton className="h-32 w-full rounded-xl" />
        </div>
      )}

      {cases?.length === 0 && (
        <EmptyState
          icon={SearchX}
          title="No investigations yet"
          text="When a lecture leaks, upload the recording and Vanta names the account it came from."
          action={<NewInvestigationDialog onCreated={reload} />}
        />
      )}

      {cases && cases.length > 0 && (
        <div className="flex flex-col gap-4">
          <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)}>
            <div className="-mx-1 overflow-x-auto px-1 pb-2 [scrollbar-width:none]">
              <TabsList>
                {Object.entries(filters).map(([key, { label }]) => (
                  <TabsTrigger key={key} value={key} className="px-3">
                    {label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
          </Tabs>

          {visible?.length === 0 && (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No {filters[filter].label.toLowerCase()} investigations.
            </p>
          )}
          {visible && visible.length > 0 && <CaseBrowser cases={visible} />}
        </div>
      )}
    </>
  )
}
