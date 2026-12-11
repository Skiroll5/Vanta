import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { api } from '@/lib/api'
import { useCourses } from '@/lib/courses'
import { useAuth } from '@/lib/auth'
import type { Course } from '@/lib/types'
import { courseBody } from './courseBody'
import CourseForm, { type CourseValues } from './CourseForm'
import FormDialog from './FormDialog'

type DialogProps = { open: boolean; onOpenChange: (open: boolean) => void }

export function NewCourseDialog({ open, onOpenChange }: DialogProps) {
  const { user } = useAuth()
  const { reload } = useCourses()
  const navigate = useNavigate()

  async function create(values: CourseValues) {
    const { course } = await api<{ course: { id: string } }>('/courses', {
      method: 'POST',
      body: courseBody(values, user?.role === 'admin'),
    })
    reload()
    toast.success('Course created')
    navigate(`/courses/${course.id}`)
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="New course"
      description="Students join with an invitation code that you can share afterwards."
    >
      <CourseForm
        submitLabel="Create course"
        busyLabel="Creating..."
        onSubmit={create}
        onCancel={() => onOpenChange(false)}
      />
    </FormDialog>
  )
}

export function EditCourseDialog({
  course,
  open,
  onOpenChange,
  onSaved,
}: DialogProps & { course: Course; onSaved: () => void }) {
  const { user } = useAuth()

  async function save(values: CourseValues) {
    await api(`/courses/${course.id}`, {
      method: 'PATCH',
      body: courseBody(values, user?.role === 'admin'),
    })
    onSaved()
    toast.success('Course updated')
    onOpenChange(false)
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Edit course"
      description="Change how the course appears to everyone."
    >
      <CourseForm
        initial={course}
        submitLabel="Save changes"
        busyLabel="Saving..."
        onSubmit={save}
        onCancel={() => onOpenChange(false)}
      />
    </FormDialog>
  )
}

// Used by the course menu and the settings tab: the title must be typed.
export function DeleteCourseDialog({
  course,
  open,
  onOpenChange,
}: DialogProps & { course: Course }) {
  const { reload } = useCourses()
  const navigate = useNavigate()

  async function remove() {
    await api(`/courses/${course.id}`, { method: 'DELETE' })
    navigate('/courses')
    reload()
    toast.success('Course deleted')
  }

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Delete this course?"
      description="This permanently deletes the course with all its lectures, enrollments and leak investigations. It cannot be undone."
      confirmLabel="Delete course"
      destructive
      requireText={course.title}
      onConfirm={remove}
    />
  )
}
