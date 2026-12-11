import { useState } from 'react'
import { toast } from 'sonner'
import FormField from '@/components/common/FormField'
import { api } from '@/lib/api'
import FormDialog, { FormActions } from './FormDialog'
import { useSubmit } from './useSubmit'

export default function AddStudentDialog({
  courseId,
  open,
  onOpenChange,
  onAdded,
}: {
  courseId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onAdded: () => void
}) {
  const [email, setEmail] = useState('')

  const { submit, busy, error } = useSubmit(async () => {
    const { student } = await api<{ student: { name: string } }>(
      `/courses/${courseId}/students`,
      { method: 'POST', body: JSON.stringify({ email: email.trim() }) },
    )
    onAdded()
    toast.success(`${student.name} was added to the course`)
    setEmail('')
    onOpenChange(false)
  })

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Add a student"
      description="Enrol an existing student account by its email address."
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <FormField
          label="Student email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="student@example.com"
          required
          autoFocus
        />
        <FormActions
          error={error}
          busy={busy}
          submitLabel="Add student"
          busyLabel="Adding..."
          disabled={!email.trim()}
          onCancel={() => onOpenChange(false)}
        />
      </form>
    </FormDialog>
  )
}
