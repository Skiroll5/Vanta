import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import type { Course } from '@/lib/types'
import CourseForm, { type CourseValues } from './CourseForm'
import { DeleteCourseDialog } from './CourseDialogs'
import { courseBody } from './courseBody'

export default function SettingsTab({
  course,
  onChanged,
}: {
  course: Course
  onChanged: () => void
}) {
  const { user } = useAuth()
  const [deleting, setDeleting] = useState(false)

  async function save(values: CourseValues) {
    await api(`/courses/${course.id}`, {
      method: 'PATCH',
      body: courseBody(values, user?.role === 'admin'),
    })
    onChanged()
    toast.success('Course updated')
  }

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <section className="rounded-xl border bg-card p-5">
        <h2 className="text-lg font-semibold tracking-tight">Course details</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          The title and description appear on the course page and in the catalogue.
        </p>
        <CourseForm
          initial={course}
          submitLabel="Save changes"
          busyLabel="Saving..."
          onSubmit={save}
        />
      </section>

      <section className="rounded-xl border border-destructive/40 bg-card p-5">
        <h2 className="text-lg font-semibold tracking-tight text-destructive">Danger zone</h2>
        <p className="mt-1 mb-4 text-sm text-muted-foreground">
          Deleting a course removes its lectures, enrollments and leak investigations for good.
        </p>
        <Button variant="destructive" onClick={() => setDeleting(true)}>
          Delete course
        </Button>
      </section>

      <DeleteCourseDialog course={course} open={deleting} onOpenChange={setDeleting} />
    </div>
  )
}
