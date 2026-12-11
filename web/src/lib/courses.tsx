import { createContext, useContext, type ReactNode } from 'react'
import type { Course } from '@/lib/types'
import { useApi } from '@/lib/useApi'

type CoursesValue = {
  courses: Course[]
  loading: boolean
  reload: () => void
}

const CoursesContext = createContext<CoursesValue | null>(null)

// The signed-in user's courses, loaded once and shared by the sidebar and the
// courses page. Call `reload` after creating, joining, editing or deleting one.
export function CoursesProvider({ children }: { children: ReactNode }) {
  const { data, error, reload } = useApi<{ courses: Course[] }>('/courses')
  const value = {
    courses: data?.courses ?? [],
    loading: !data && !error,
    reload,
  }
  return <CoursesContext value={value}>{children}</CoursesContext>
}

export function useCourses() {
  const ctx = useContext(CoursesContext)
  if (!ctx) throw new Error('useCourses must be used inside <CoursesProvider>')
  return ctx
}

// Admins and the teacher who owns the course may change it.
export function canManageCourse(
  user: { id: string; role: string } | null,
  course: { teacherId: string } | undefined,
) {
  if (!user || !course) return false
  return user.role === 'admin' || (user.role === 'teacher' && course.teacherId === user.id)
}
