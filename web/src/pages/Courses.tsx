import { useEffect, useState } from 'react'
import { BookOpen, Plus, Search, UserPlus } from 'lucide-react'
import { useSearchParams } from 'react-router'
import EmptyState from '@/components/common/EmptyState'
import PageHeader from '@/components/common/PageHeader'
import CourseCard, { CourseCardSkeleton } from '@/components/course/CourseCard'
import { NewCourseDialog } from '@/components/course/CourseDialogs'
import JoinCourseDialog from '@/components/course/JoinCourseDialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/lib/auth'
import { useCourses } from '@/lib/courses'

export default function Courses() {
  const { user } = useAuth()
  const { courses, loading } = useCourses()
  const [params, setParams] = useSearchParams()
  const isStudent = user?.role === 'student'

  const [search, setSearch] = useState('')
  // The dashboard links here with ?new=1 or ?join=1 to open a dialog at once.
  const [newOpen, setNewOpen] = useState(() => params.get('new') === '1' && !isStudent)
  const [joinOpen, setJoinOpen] = useState(() => params.get('join') === '1' && isStudent)

  useEffect(() => {
    if (params.has('new') || params.has('join')) setParams({}, { replace: true })
  }, [params, setParams])

  const query = search.trim().toLowerCase()
  const shown = courses.filter(
    (c) =>
      c.title.toLowerCase().includes(query) ||
      c.teacherName.toLowerCase().includes(query),
  )

  const actions = isStudent ? (
    <Button onClick={() => setJoinOpen(true)}>
      <UserPlus />
      Join course
    </Button>
  ) : (
    <Button onClick={() => setNewOpen(true)}>
      <Plus />
      New course
    </Button>
  )

  return (
    <>
      <PageHeader
        title="Courses"
        description={
          isStudent
            ? 'The courses you are enrolled in.'
            : user?.role === 'admin'
              ? 'Every course on the platform.'
              : 'The courses you teach.'
        }
        actions={actions}
      />

      {courses.length > 0 && (
        <div className="relative mb-6 max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search courses"
            aria-label="Search courses"
            className="pl-8"
          />
        </div>
      )}

      {loading && (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <CourseCardSkeleton key={i} />
          ))}
        </div>
      )}

      {!loading && courses.length === 0 && (
        <EmptyState
          icon={BookOpen}
          title={isStudent ? 'No courses yet' : 'No courses to show'}
          text={
            isStudent
              ? 'Ask your teacher for an invitation code and join your first course.'
              : user?.role === 'admin'
                ? 'Create the first course and assign it to a teacher.'
                : 'Create your first course, then share its invitation code with students.'
          }
          action={actions}
        />
      )}

      {!loading && courses.length > 0 && shown.length === 0 && (
        <EmptyState
          icon={Search}
          title="No matching courses"
          text={`Nothing matches "${search.trim()}".`}
        />
      )}

      {shown.length > 0 && (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((course) => (
            <CourseCard key={course.id} course={course} />
          ))}
        </div>
      )}

      {isStudent ? (
        <JoinCourseDialog open={joinOpen} onOpenChange={setJoinOpen} />
      ) : (
        <NewCourseDialog open={newOpen} onOpenChange={setNewOpen} />
      )}
    </>
  )
}
