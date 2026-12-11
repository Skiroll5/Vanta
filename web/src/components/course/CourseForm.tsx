import { useState } from 'react'
import FormField from '@/components/common/FormField'
import { useAuth } from '@/lib/auth'
import { FormActions } from './FormDialog'
import TeacherSelect from './TeacherSelect'
import TextareaField from './TextareaField'
import { useSubmit } from './useSubmit'

export type CourseValues = { title: string; description: string; teacherId: string }

// Title, description and (for admins) the teacher: used to create a course,
// from the edit dialog and on the settings tab.
export default function CourseForm({
  initial,
  submitLabel,
  busyLabel,
  onSubmit,
  onCancel,
}: {
  initial?: Partial<CourseValues>
  submitLabel: string
  busyLabel: string
  onSubmit: (values: CourseValues) => Promise<unknown>
  onCancel?: () => void
}) {
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin'
  const [title, setTitle] = useState(initial?.title ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [teacherId, setTeacherId] = useState(initial?.teacherId ?? '')

  const { submit, busy, error } = useSubmit(() =>
    onSubmit({ title: title.trim(), description: description.trim(), teacherId }),
  )

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <FormField
        label="Title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        maxLength={120}
        required
        autoFocus
      />
      <TextareaField
        label="Description"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="What will students learn?"
        rows={3}
      />
      {isAdmin && <TeacherSelect value={teacherId} onChange={setTeacherId} />}
      <FormActions
        error={error}
        busy={busy}
        submitLabel={submitLabel}
        busyLabel={busyLabel}
        disabled={!title.trim() || (isAdmin && !teacherId)}
        onCancel={onCancel}
      />
    </form>
  )
}
