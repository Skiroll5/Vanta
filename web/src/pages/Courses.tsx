import { useCallback, useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { Link } from 'react-router'
import JoinCourse from '@/components/JoinCourse'
import PageHeader from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import type { Course } from '@/lib/types'

const emptyText = {
  admin: 'There are no courses yet.',
  teacher: 'You have not created a course yet.',
  student: 'You have not joined a course yet. Enter an invitation code above.',
}

export default function Courses() {
  const { user } = useAuth()
  const [courses, setCourses] = useState<Course[] | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const data = await api<{ courses: Course[] }>('/courses')
      setCourses(data.courses)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load courses')
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const canCreate = user?.role === 'admin' || user?.role === 'teacher'

  return (
    <>
      <PageHeader
        title="Courses"
        description={
          user?.role === 'student'
            ? 'The courses you are enrolled in.'
            : 'Manage courses and who can watch them.'
        }
        actions={
          canCreate && (
            <Button render={<Link to="/courses/new" />} nativeButton={false}>
              <Plus />
              New course
            </Button>
          )
        }
      />

      {user?.role === 'student' && <JoinCourse onJoined={load} />}

      {error && <p className="text-sm text-destructive">{error}</p>}
      {!courses && !error && (
        <p className="text-sm text-muted-foreground">Loading...</p>
      )}

      {courses && courses.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {user ? emptyText[user.role] : ''}
        </p>
      )}

      {courses && courses.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {courses.map((course) => (
            <Link key={course.id} to={`/courses/${course.id}`}>
              <Card className="h-full transition-colors hover:bg-accent/40">
                <CardHeader>
                  <CardTitle>{course.title}</CardTitle>
                  <CardDescription className="line-clamp-2">
                    {course.description || 'No description'}
                  </CardDescription>
                  <p className="pt-2 text-xs text-muted-foreground">
                    {course.teacherEmail}
                  </p>
                </CardHeader>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  )
}
