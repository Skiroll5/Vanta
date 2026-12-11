import { useState } from 'react'
import { toast } from 'sonner'
import FileDropzone from '@/components/common/FileDropzone'
import FormField from '@/components/common/FormField'
import { Progress } from '@/components/ui/progress'
import { formatBytes } from '@/lib/format'
import { uploadWithProgress } from '@/lib/upload'
import FormDialog, { FormActions } from './FormDialog'
import TextareaField from './TextareaField'
import { useSubmit } from './useSubmit'

type Props = {
  courseId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onUploaded: () => void
}

// Mounted only while open, so every upload starts with an empty form.
export default function UploadLectureDialog({ open, ...props }: Props) {
  return open ? <UploadDialog {...props} /> : null
}

function UploadDialog({ courseId, onOpenChange, onUploaded }: Omit<Props, 'open'>) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [progress, setProgress] = useState(0) // 0..1 of the bytes sent

  const { submit, busy, error } = useSubmit(async () => {
    if (!file) return
    const form = new FormData()
    form.append('title', title.trim())
    form.append('description', description.trim())
    form.append('file', file)
    await uploadWithProgress(`/courses/${courseId}/videos`, form, setProgress)
    onUploaded()
    toast.success('Uploaded — watermarking has started')
    onOpenChange(false)
  })

  return (
    <FormDialog
      open
      onOpenChange={onOpenChange}
      dismissible={!busy}
      title="Upload lecture"
      description="The video is watermarked after the upload. That takes a few minutes, and students see it once it is ready."
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <FormField
          label="Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          disabled={busy}
          required
          autoFocus
        />
        <TextareaField
          label="Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={busy}
          rows={3}
        />
        <FileDropzone file={file} onChange={setFile} disabled={busy} />

        {busy && (
          <div className="flex flex-col gap-1.5">
            <Progress value={progress * 100} />
            <p className="text-xs text-muted-foreground">
              {progress < 1
                ? `Uploading ${Math.round(progress * 100)}% of ${formatBytes(file?.size ?? 0)}. Keep this window open.`
                : 'Upload complete, finishing up...'}
            </p>
          </div>
        )}

        <FormActions
          error={error}
          busy={busy}
          submitLabel="Upload"
          busyLabel="Uploading..."
          disabled={!title.trim() || !file}
          onCancel={() => onOpenChange(false)}
        />
      </form>
    </FormDialog>
  )
}
