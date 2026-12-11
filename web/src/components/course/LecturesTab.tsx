import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Clapperboard, Upload } from 'lucide-react'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import EmptyState from '@/components/common/EmptyState'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api'
import type { Course, Lecture } from '@/lib/types'
import { useApi } from '@/lib/useApi'
import EditLectureDialog from './EditLectureDialog'
import LectureRow from './LectureRow'
import UploadLectureDialog from './UploadLectureDialog'

const POLL_MS = 2500

export default function LecturesTab({
  course,
  canManage,
  onChanged,
}: {
  course: Course
  canManage: boolean
  onChanged: () => void // the course counts may have changed
}) {
  const { data, error, reload } = useApi<{ videos: Lecture[] }>(`/courses/${course.id}/videos`)
  const lectures = data?.videos
  const [uploadOpen, setUploadOpen] = useState(false)
  const [editing, setEditing] = useState<Lecture | null>(null)
  const [deleting, setDeleting] = useState<Lecture | null>(null)

  // Watermarking takes minutes: poll while the worker may still change a lecture.
  const working = lectures?.some((l) => l.status === 'uploaded' || l.status === 'processing')
  useEffect(() => {
    if (!working) return
    const timer = setInterval(reload, POLL_MS)
    return () => clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload is recreated every render
  }, [working])

  // When the last lecture finishes, the course's lecture count has changed too.
  const wasWorking = useRef(false)
  useEffect(() => {
    if (wasWorking.current && !working) onChanged()
    wasWorking.current = !!working
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to `working`
  }, [working])

  async function remove(lecture: Lecture) {
    await api(`/courses/${course.id}/videos/${lecture.id}`, { method: 'DELETE' })
    reload()
    onChanged()
    toast.success('Lecture deleted')
  }

  const uploadButton = (
    <Button onClick={() => setUploadOpen(true)}>
      <Upload />
      Upload lecture
    </Button>
  )

  return (
    <div className="flex flex-col gap-4">
      {canManage && lectures && lectures.length > 0 && (
        <div className="flex justify-end">{uploadButton}</div>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}

      {!lectures && !error && (
        <div className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
      )}

      {lectures?.length === 0 && (
        <EmptyState
          icon={Clapperboard}
          title="No lectures yet"
          text={
            canManage
              ? 'Upload a video. It is watermarked per student before it appears here.'
              : 'Your teacher has not published a lecture yet. Check back soon.'
          }
          action={canManage ? uploadButton : undefined}
        />
      )}

      {lectures && lectures.length > 0 && (
        <ol className="flex flex-col gap-3">
          {lectures.map((lecture, i) => (
            <LectureRow
              key={lecture.id}
              index={i + 1}
              lecture={lecture}
              courseId={course.id}
              canManage={canManage}
              onEdit={() => setEditing(lecture)}
              onDelete={() => setDeleting(lecture)}
            />
          ))}
        </ol>
      )}

      {canManage && (
        <>
          <UploadLectureDialog
            courseId={course.id}
            open={uploadOpen}
            onOpenChange={setUploadOpen}
            onUploaded={() => {
              reload()
              onChanged()
            }}
          />
          <EditLectureDialog
            courseId={course.id}
            lecture={editing}
            onClose={() => setEditing(null)}
            onSaved={reload}
          />
          <ConfirmDialog
            open={deleting !== null}
            onOpenChange={(open) => !open && setDeleting(null)}
            title={`Delete "${deleting?.title ?? ''}"?`}
            description="Students lose access to it, and leaks of it can no longer be traced."
            confirmLabel="Delete lecture"
            destructive
            onConfirm={() => (deleting ? remove(deleting) : undefined)}
          />
        </>
      )}
    </div>
  )
}
