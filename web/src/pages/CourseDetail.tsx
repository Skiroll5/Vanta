import { useState } from 'react'
import { ArrowLeft, BookX } from 'lucide-react'
import { Link, useParams } from 'react-router'
import EmptyState from '@/components/common/EmptyState'
import { DeleteCourseDialog, EditCourseDialog } from '@/components/course/CourseDialogs'
import CourseHero from '@/components/course/CourseHero'
import LecturesTab from '@/components/course/LecturesTab'
import SettingsTab from '@/components/course/SettingsTab'
import StudentsTab from '@/components/course/StudentsTab'
import CourseInvestigations from '@/components/investigation/CourseInvestigations'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuth } from '@/lib/auth'
import { useBreadcrumbLabel } from '@/lib/breadcrumbs'
import { canManageCourse, useCourses } from '@/lib/courses'
import type { Course } from '@/lib/types'
import { useApi } from '@/lib/useApi'

// Keyed by id so moving between courses never shows the previous one.
export default function CourseDetail() {
  const { id } = useParams()
  return <CourseView key={id} id={id ?? ''} />
}

function CourseView({ id }: { id: string }) {
  const { user } = useAuth()
  const { reload: reloadCourses } = useCourses()
  const { data, error, reload } = useApi<{ course: Course }>(`/courses/${id}`)
  const course = data?.course
  const [dialog, setDialog] = useState<'edit' | 'delete' | null>(null)

  useBreadcrumbLabel(course?.title)

  // Something changed that the hero, the invite code or the sidebar shows.
  function refresh() {
    reload()
    reloadCourses()
  }

  if (error) {
    return (
      <EmptyState
        icon={BookX}
        title="Course not found"
        text="It may have been deleted, or you are not enrolled in it."
        action={
          <Button variant="outline" render={<Link to="/courses" />} nativeButton={false}>
            <ArrowLeft />
            Back to courses
          </Button>
        }
      />
    )
  }

  if (!course) return <CourseSkeleton />

  const canManage = canManageCourse(user, course)

  return (
    <div className="flex flex-col gap-6">
      <CourseHero
        course={course}
        canManage={canManage}
        onEdit={() => setDialog('edit')}
        onDelete={() => setDialog('delete')}
      />

      <Tabs defaultValue="lectures">
        <TabsList variant="line" className="h-auto w-full justify-start">
          <TabsTrigger value="lectures" className="flex-none px-3 py-2">Lectures</TabsTrigger>
          {canManage && (
            <>
              <TabsTrigger value="students" className="flex-none px-3 py-2">Students</TabsTrigger>
              <TabsTrigger value="investigations" className="flex-none px-3 py-2">Investigations</TabsTrigger>
              <TabsTrigger value="settings" className="flex-none px-3 py-2">Settings</TabsTrigger>
            </>
          )}
        </TabsList>

        <TabsContent value="lectures" className="pt-4">
          <LecturesTab course={course} canManage={canManage} onChanged={refresh} />
        </TabsContent>
        {canManage && (
          <>
            <TabsContent value="students" className="pt-4">
              <StudentsTab course={course} onChanged={refresh} />
            </TabsContent>
            <TabsContent value="investigations" className="pt-4">
              <CourseInvestigations courseId={course.id} />
            </TabsContent>
            <TabsContent value="settings" className="pt-4">
              <SettingsTab course={course} onChanged={refresh} />
            </TabsContent>
          </>
        )}
      </Tabs>

      {canManage && (
        <>
          <EditCourseDialog
            course={course}
            open={dialog === 'edit'}
            onOpenChange={(open) => setDialog(open ? 'edit' : null)}
            onSaved={refresh}
          />
          <DeleteCourseDialog
            course={course}
            open={dialog === 'delete'}
            onOpenChange={(open) => setDialog(open ? 'delete' : null)}
          />
        </>
      )}
    </div>
  )
}

function CourseSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-48 rounded-2xl" />
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-24 rounded-xl" />
    </div>
  )
}
