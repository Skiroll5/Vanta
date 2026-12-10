import { useCallback, useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { api } from '@/lib/api'

type Student = { id: string; email: string; enrolledAt: string }

export default function CourseStudents({ courseId }: { courseId: string }) {
  const [students, setStudents] = useState<Student[] | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const data = await api<{ students: Student[] }>(
        `/courses/${courseId}/students`,
      )
      setStudents(data.students)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load students')
    }
  }, [courseId])

  useEffect(() => {
    load()
  }, [load])

  async function remove(studentId: string) {
    setError('')
    try {
      await api(`/courses/${courseId}/enrollments/${studentId}`, {
        method: 'DELETE',
      })
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove student')
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Students</CardTitle>
        <CardDescription>
          Students who joined with the invitation code. Removing one revokes
          their access; they can rejoin while the code still works.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {error && <p className="text-sm text-destructive">{error}</p>}
        {!students && !error && (
          <p className="text-sm text-muted-foreground">Loading...</p>
        )}
        {students && students.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No students have joined yet.
          </p>
        )}

        {students && students.length > 0 && (
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Email</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {students.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>{s.email}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {new Date(s.enrolledAt).toLocaleDateString()}
                    </TableCell>
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove ${s.email}`}
                        onClick={() => remove(s.id)}
                      >
                        <X />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
