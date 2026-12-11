import { SearchX } from 'lucide-react'
import EmptyState from '@/components/common/EmptyState'
import { Skeleton } from '@/components/ui/skeleton'
import CaseBrowser from './CaseBrowser'
import NewInvestigationDialog from './NewInvestigationDialog'
import { useCases } from './useCases'

// The Investigations tab of a course page.
export default function CourseInvestigations({ courseId }: { courseId: string }) {
  const { cases, error, reload } = useCases(`/courses/${courseId}/cases`)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Trace a leaked recording back to the account it was streamed from.
        </p>
        {cases && cases.length > 0 && (
          <NewInvestigationDialog courseId={courseId} onCreated={reload} />
        )}
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}
      {!cases && !error && <Skeleton className="h-32 w-full rounded-xl" />}

      {cases?.length === 0 && (
        <EmptyState
          icon={SearchX}
          title="No investigations yet"
          text="When a lecture leaks, upload the recording here and Vanta names the account it came from."
          action={<NewInvestigationDialog courseId={courseId} onCreated={reload} />}
        />
      )}

      {cases && cases.length > 0 && <CaseBrowser cases={cases} />}
    </div>
  )
}
