export type Role = 'admin' | 'teacher' | 'student'

export type User = { id: string; email: string; name: string; role: Role }

export type Course = {
  id: string
  title: string
  description: string
  teacherId: string
  teacherEmail: string
  teacherName: string
  createdAt: string
  lectureCount: number // ready lectures only
  studentCount?: number // staff only
  // Only present for admins and the owning teacher.
  inviteCode?: string
}

export type VideoStatus = 'uploaded' | 'processing' | 'ready' | 'failed'

// A lecture. The API calls it a video; the UI says "lecture".
export type Lecture = {
  id: string
  title: string
  description: string
  status: VideoStatus
  progressStage: string | null
  progressDone: number | null
  progressTotal: number | null
  error: string | null
  createdAt: string
  duration: number | null // seconds, known once processed
  processingSeconds: number | null // upload stored -> ready (or failed)
  timings: Record<string, number> | null // seconds per processing stage
  watched?: boolean // for the caller
  viewers?: number // students who have watched it (on the watch page only)
}

export type Student = {
  id: string
  email: string
  name: string
  enrolledAt: string
}

export type Verdict = {
  verdict: 'IDENTIFIED' | 'INCONCLUSIVE'
  reason?: string // set when the API could not even build a shortlist (no video with that tag, nobody streamed it)
  videos?: string[] // titles of the course's videos whose tag the leak carries
  first_seen?: string // when the identified person first streamed one of them (ISO)
  // Everything below is missing when `reason` is set.
  person?: { name: string; email: string; role: Role }
  posterior?: number
  match?: [number, number] // [positions where the best code agrees, positions observed]
  shortlist?: [string, number][] // ["email (role)", probability], best first
  tag?: number
  clock?: { locked: boolean; rate: number; offset: number; matches: number; windows: number }
}

export type Case = {
  id: string
  status: 'queued' | 'processing' | 'done' | 'failed'
  progressStage: string | null
  progressDone: number | null
  progressTotal: number | null
  verdict: Verdict | null
  error: string | null
  createdAt: string
  processingSeconds: number | null // upload stored -> done (or failed)
  timings: Record<string, number> | null // seconds per analysis stage
  filename?: string | null
  courseId?: string
  courseTitle?: string // on GET /cases
  openedBy?: string // name of the person who started it
}

export type ManagedUser = {
  id: string
  email: string
  name: string
  role: Role
  createdAt: string
}

// GET /viewing-sessions/:code: whose on-screen code it is (staff of the course only)
export type ViewingSession = {
  code: string
  startedAt: string
  tampering: number // times the player reported its code hidden or covered
  viewer: { id: string; name: string; email: string; role: Role }
  video: { id: string; title: string }
  course: { id: string; title: string }
}
