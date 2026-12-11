import { useState } from 'react'
import { toast } from 'sonner'
import { UserMinus, UserPlus, Users } from 'lucide-react'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import EmptyState from '@/components/common/EmptyState'
import UserAvatar from '@/components/common/UserAvatar'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { api } from '@/lib/api'
import { formatRelative } from '@/lib/format'
import type { Course, Student } from '@/lib/types'
import { useApi } from '@/lib/useApi'
import AddStudentDialog from './AddStudentDialog'
import InviteCodeCard from './InviteCodeCard'

export default function StudentsTab({
  course,
  onChanged,
}: {
  course: Course
  onChanged: () => void // invite code or student count changed
}) {
  const { data, error, reload } = useApi<{ students: Student[] }>(`/courses/${course.id}/students`)
  const students = data?.students
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<Student | null>(null)

  async function remove(student: Student) {
    await api(`/courses/${course.id}/enrollments/${student.id}`, { method: 'DELETE' })
    reload()
    onChanged()
    toast.success(`${student.name} was removed from the course`)
  }

  const addButton = (
    <Button onClick={() => setAdding(true)}>
      <UserPlus />
      Add student
    </Button>
  )

  return (
    <div className="flex flex-col gap-6">
      {course.inviteCode && (
        <InviteCodeCard courseId={course.id} code={course.inviteCode} onRegenerated={onChanged} />
      )}

      <div className="flex items-center justify-between gap-4">
        <h2 className="text-lg font-semibold tracking-tight">
          Students{students && ` (${students.length})`}
        </h2>
        {students && students.length > 0 && (
          <Button variant="outline" onClick={() => setAdding(true)}>
            <UserPlus />
            Add student
          </Button>
        )}
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}
      {!students && !error && <Skeleton className="h-40 rounded-xl" />}

      {students?.length === 0 && (
        <EmptyState
          icon={Users}
          title="No students yet"
          text="Share the invitation code above and students can join by themselves, or add one by email."
          action={addButton}
        />
      )}

      {students && students.length > 0 && (
        <div className="rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead className="hidden sm:table-cell">Email</TableHead>
                <TableHead className="hidden md:table-cell">Joined</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {students.map((s) => (
                <TableRow key={s.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <UserAvatar name={s.name} />
                      <div className="min-w-0">
                        <p className="truncate font-medium">{s.name}</p>
                        <p className="truncate text-xs text-muted-foreground sm:hidden">{s.email}</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground sm:table-cell">{s.email}</TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">
                    {formatRelative(s.enrolledAt)}
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${s.name}`}
                      onClick={() => setRemoving(s)}
                    >
                      <UserMinus />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <AddStudentDialog
        courseId={course.id}
        open={adding}
        onOpenChange={setAdding}
        onAdded={() => {
          reload()
          onChanged()
        }}
      />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={`Remove ${removing?.name ?? 'student'}?`}
        description="They lose access immediately. Leaks of lectures they already watched can still be traced to them."
        confirmLabel="Remove student"
        destructive
        onConfirm={() => (removing ? remove(removing) : undefined)}
      />
    </div>
  )
}
