import { BookOpen, GraduationCap, Plus, Telescope, Users as UsersIcon, Video } from 'lucide-react'
import { Link } from 'react-router'
import CourseTile from '@/components/dashboard/CourseTile'
import HowVantaWorks from '@/components/dashboard/HowVantaWorks'
import RecentInvestigations from '@/components/dashboard/RecentInvestigations'
import EmptyState from '@/components/common/EmptyState'
import PageHeader from '@/components/common/PageHeader'
import StatCard from '@/components/common/StatCard'
import { buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/lib/auth'
import type { Case, Course, ManagedUser, Role } from '@/lib/types'
import { useApi } from '@/lib/useApi'

const subtitles: Record<Role, string> = {
  student: 'Pick up where you left off.',
  teacher: 'Your courses and the latest on leaked recordings.',
  admin: 'An overview of everything on Vanta Learn.',
}

function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

const sum = (courses: Course[], pick: (c: Course) => number) =>
  courses.reduce((total, c) => total + pick(c), 0)

export default function Dashboard() {
  const { user } = useAuth()
  const isStaff = user?.role !== 'student'
  const isAdmin = user?.role === 'admin'

  const courses = useApi<{ courses: Course[] }>('/courses').data?.courses
  const cases = useApi<{ cases: Case[] }>(isStaff ? '/cases' : null).data?.cases
  const users = useApi<{ users: ManagedUser[] }>(isAdmin ? '/users' : null).data?.users

  if (!user) return null

  const lectures = courses && sum(courses, (c) => c.lectureCount)
  const students = courses && sum(courses, (c) => c.studentCount ?? 0)

  return (
    <>
      <PageHeader
        title={`${greeting()}, ${user.name.split(' ')[0]}`}
        description={subtitles[user.role]}
        actions={
          <>
            {isAdmin && (
              <Link to="/users" className={buttonVariants({ variant: 'outline' })}>
                <UsersIcon />
                Manage users
              </Link>
            )}
            <Link
              to={isStaff ? '/courses?new=1' : '/courses?join=1'}
              className={buttonVariants()}
            >
              <Plus />
              {isStaff ? 'New course' : 'Join a course'}
            </Link>
          </>
        }
      />

      <div className="mb-8 grid grid-cols-2 gap-4 xl:grid-cols-4">
        {isAdmin && <StatCard label="Users" value={users?.length} icon={UsersIcon} />}
        <StatCard
          label={user.role === 'student' ? 'Enrolled courses' : 'Courses'}
          value={courses?.length}
          icon={BookOpen}
        />
        <StatCard
          label={user.role === 'student' ? 'Lectures available' : 'Lectures'}
          value={lectures}
          icon={Video}
        />
        {isStaff && <StatCard label="Students" value={students} icon={GraduationCap} />}
        {isStaff && <StatCard label="Investigations" value={cases?.length} icon={Telescope} />}
      </div>

      <div className="grid gap-8 lg:grid-cols-3">
        <section className={isStaff ? 'lg:col-span-2' : 'lg:col-span-3'}>
          <h2 className="mb-3 text-base font-semibold">
            {isAdmin ? 'Recent courses' : 'Your courses'}
          </h2>
          {!courses && <Skeleton className="h-20 w-full rounded-xl" />}
          {courses?.length === 0 && (
            <EmptyState
              icon={BookOpen}
              title={isStaff ? 'No courses yet' : 'You have not joined a course'}
              text={
                isStaff
                  ? 'Create a course, then upload your first lecture.'
                  : 'Ask your teacher for an invite code and join your first course.'
              }
              action={
                <Link
                  to={isStaff ? '/courses?new=1' : '/courses?join=1'}
                  className={buttonVariants()}
                >
                  {isStaff ? 'New course' : 'Join a course'}
                </Link>
              }
            />
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            {courses?.slice(0, 6).map((c) => <CourseTile key={c.id} course={c} />)}
          </div>
        </section>

        {isStaff && (
          <section>
            {cases ? (
              <RecentInvestigations cases={cases} />
            ) : (
              <Skeleton className="h-40 w-full rounded-xl" />
            )}
          </section>
        )}
      </div>

      {isStaff && (
        <div className="mt-8">
          <HowVantaWorks />
        </div>
      )}
    </>
  )
}
