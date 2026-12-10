export type Course = {
  id: string
  title: string
  description: string
  teacherId: string
  teacherEmail: string
  createdAt: string
  // Only present for admins and the owning teacher.
  inviteCode?: string
}
