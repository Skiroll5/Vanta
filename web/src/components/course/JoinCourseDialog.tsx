import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import FormField from '@/components/common/FormField'
import { api } from '@/lib/api'
import { useCourses } from '@/lib/courses'
import FormDialog, { FormActions } from './FormDialog'
import { useSubmit } from './useSubmit'

export default function JoinCourseDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [code, setCode] = useState('')
  const { reload } = useCourses()
  const navigate = useNavigate()

  const { submit, busy, error } = useSubmit(async () => {
    const { course } = await api<{ course: { id: string; title: string } }>(
      '/courses/join',
      { method: 'POST', body: JSON.stringify({ code: code.trim() }) },
    )
    reload()
    toast.success(`You joined ${course.title}`)
    navigate(`/courses/${course.id}`)
  })

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Join a course"
      description="Enter the invitation code your teacher gave you."
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <FormField
          label="Invitation code"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          className="font-mono tracking-widest uppercase"
          autoComplete="off"
          autoFocus
          required
        />
        <FormActions
          error={error}
          busy={busy}
          submitLabel="Join course"
          busyLabel="Joining..."
          disabled={!code.trim()}
          onCancel={() => onOpenChange(false)}
        />
      </form>
    </FormDialog>
  )
}
