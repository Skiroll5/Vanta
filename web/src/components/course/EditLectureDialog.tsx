import { useState } from 'react'
import { toast } from 'sonner'
import FormField from '@/components/common/FormField'
import { api } from '@/lib/api'
import type { Lecture } from '@/lib/types'
import FormDialog, { FormActions } from './FormDialog'
import TextareaField from './TextareaField'
import { useSubmit } from './useSubmit'

export default function EditLectureDialog({
  courseId,
  lecture,
  onClose,
  onSaved,
}: {
  courseId: string
  lecture: Lecture | null // the dialog is open while a lecture is set
  onClose: () => void
  onSaved: () => void
}) {
  return (
    <FormDialog
      open={lecture !== null}
      onOpenChange={(open) => !open && onClose()}
      title="Edit lecture"
      description="Change the title and description students see."
    >
      {/* The form mounts per lecture, so it always starts from its values. */}
      {lecture && (
        <EditForm
          key={lecture.id}
          courseId={courseId}
          lecture={lecture}
          onClose={onClose}
          onSaved={onSaved}
        />
      )}
    </FormDialog>
  )
}

function EditForm({
  courseId,
  lecture,
  onClose,
  onSaved,
}: {
  courseId: string
  lecture: Lecture
  onClose: () => void
  onSaved: () => void
}) {
  const [title, setTitle] = useState(lecture.title)
  const [description, setDescription] = useState(lecture.description)

  const { submit, busy, error } = useSubmit(async () => {
    await api(`/courses/${courseId}/videos/${lecture.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ title: title.trim(), description: description.trim() }),
    })
    onSaved()
    toast.success('Lecture updated')
    onClose()
  })

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <FormField label="Title" value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus />
      <TextareaField label="Description" value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
      <FormActions
        error={error}
        busy={busy}
        submitLabel="Save changes"
        busyLabel="Saving..."
        disabled={!title.trim()}
        onCancel={onClose}
      />
    </form>
  )
}
