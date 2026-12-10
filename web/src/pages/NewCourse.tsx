import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import PageHeader from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { api, errorMessage } from '@/lib/api'
import { useAuth, type Role } from '@/lib/auth'
import type { Course } from '@/lib/types'
import { useApi } from '@/lib/useApi'

type UserRow = { id: string; email: string; role: Role }

export default function NewCourse() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const isAdmin = user?.role === 'admin'

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [teacherId, setTeacherId] = useState('')
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // Only admins pick the teacher, so only they need the list.
  const usersQuery = useApi<{ users: UserRow[] }>(isAdmin ? '/users' : null)
  const teachers =
    usersQuery.data?.users.filter((u) => u.role === 'teacher') ?? []
  const error = submitError || usersQuery.error

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitError('')
    setSubmitting(true)
    try {
      const data = await api<{ course: Course }>('/courses', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description,
          ...(isAdmin ? { teacherId } : {}),
        }),
      })
      navigate(`/courses/${data.course.id}`)
    } catch (err) {
      setSubmitError(errorMessage(err))
      setSubmitting(false)
    }
  }

  return (
    <>
      <PageHeader
        title="New course"
        description="Students are added to the course after it is created."
      />

      <Card className="max-w-xl">
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="title">Title</Label>
              <Input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={120}
                required
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={2000}
                rows={4}
              />
            </div>

            {isAdmin && (
              <div className="flex flex-col gap-2">
                <Label htmlFor="teacher">Teacher</Label>
                <select
                  id="teacher"
                  value={teacherId}
                  onChange={(e) => setTeacherId(e.target.value)}
                  required
                  className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
                >
                  <option value="" disabled>
                    Choose a teacher
                  </option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id} className="bg-background">
                      {t.email}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {error && <p className="text-sm text-destructive">{error}</p>}
          </CardContent>

          <CardFooter className="gap-2">
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Creating...' : 'Create course'}
            </Button>
            <Button
              variant="ghost"
              render={<Link to="/courses" />}
              nativeButton={false}
            >
              Cancel
            </Button>
          </CardFooter>
        </form>
      </Card>
    </>
  )
}
