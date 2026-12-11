import type { CourseValues } from './CourseForm'

// The API only accepts teacherId from admins.
export function courseBody(values: CourseValues, isAdmin: boolean) {
  return JSON.stringify({
    title: values.title,
    description: values.description,
    ...(isAdmin && { teacherId: values.teacherId }),
  })
}
