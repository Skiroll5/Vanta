import { useState, type FormEvent } from 'react'
import { Search } from 'lucide-react'
import { toast } from 'sonner'
import FileDropzone from '@/components/common/FileDropzone'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { errorMessage } from '@/lib/api'
import type { Case, Course } from '@/lib/types'
import { uploadWithProgress } from '@/lib/upload'
import { useApi } from '@/lib/useApi'

type Props = {
  // Fixed course (on the course page). Without it the user picks one.
  courseId?: string
  onCreated: () => void
}

// Mounted only while the dialog is open, so its state starts fresh every time.
function InvestigationForm({
  courseId,
  onCreated,
  onClose,
  setBusy,
}: Props & { onClose: () => void; setBusy: (busy: boolean) => void }) {
  const { data } = useApi<{ courses: Course[] }>(courseId ? null : '/courses')
  const courses = data?.courses
  const [chosenCourse, setChosenCourse] = useState<string | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [progress, setProgress] = useState<number | null>(null) // null: not uploading
  const [error, setError] = useState('')

  // With only one course there is nothing to choose.
  const onlyCourse = courses?.length === 1 ? courses[0].id : null
  const targetCourse = courseId ?? chosenCourse ?? onlyCourse
  const uploading = progress !== null

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!file || !targetCourse) return
    const form = new FormData()
    form.append('file', file)
    setProgress(0)
    setBusy(true)
    setError('')
    try {
      await uploadWithProgress<{ case: Case }>(
        `/courses/${targetCourse}/cases`,
        form,
        setProgress,
      )
      toast.success('Investigation started', {
        description: 'Analysis takes a few minutes.',
      })
      onCreated()
      onClose()
    } catch (err) {
      setError(errorMessage(err))
      setProgress(null)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {!courseId && (
        <div className="flex flex-col gap-1.5">
          <Label>Course</Label>
          <Select
            value={targetCourse}
            onValueChange={setChosenCourse}
            items={courses?.map((c) => ({ value: c.id, label: c.title }))}
            disabled={uploading}
          >
            <SelectTrigger className="w-full" aria-label="Course">
              <SelectValue placeholder="Choose the course the video leaked from" />
            </SelectTrigger>
            <SelectContent>
              {courses?.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <FileDropzone file={file} onChange={setFile} disabled={uploading} />

      {uploading && (
        <div className="flex flex-col gap-1.5">
          <Progress value={progress * 100} />
          <p className="text-xs text-muted-foreground">
            {progress < 1
              ? `Uploading ${Math.round(progress * 100)}%`
              : 'Upload finished, starting the analysis...'}
          </p>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={uploading}>
          Cancel
        </Button>
        <Button type="submit" disabled={!file || !targetCourse || uploading}>
          <Search />
          Start investigation
        </Button>
      </DialogFooter>
    </form>
  )
}

export default function NewInvestigationDialog(props: Props) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <DialogTrigger render={<Button />}>
        <Search />
        New investigation
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New investigation</DialogTitle>
          <DialogDescription>
            Upload a recording you found online. Vanta reads the watermark and
            names the account it was streamed from. Takes a few minutes.
          </DialogDescription>
        </DialogHeader>
        <InvestigationForm
          {...props}
          onClose={() => setOpen(false)}
          setBusy={setBusy}
        />
      </DialogContent>
    </Dialog>
  )
}
