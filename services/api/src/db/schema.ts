import {
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core'

export const roleEnum = pgEnum('role', ['admin', 'teacher', 'student'])

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: roleEnum('role').notNull().default('student'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
})

export const courses = pgTable('courses', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  teacherId: uuid('teacher_id')
    .notNull()
    .references(() => users.id, { onDelete: 'restrict' }),
  inviteCode: text('invite_code').notNull().unique(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
})

export const enrollments = pgTable(
  'enrollments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    enrolledAt: timestamp('enrolled_at').notNull().defaultNow(),
  },
  (table) => [unique().on(table.courseId, table.studentId)],
)

export const videoStatusEnum = pgEnum('video_status', [
  'uploaded',
  'processing',
  'ready',
  'failed',
])

export const videos = pgTable('videos', {
  id: uuid('id').primaryKey().defaultRandom(),
  courseId: uuid('course_id')
    .notNull()
    .references(() => courses.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  status: videoStatusEnum('status').notNull().default('uploaded'),
  rawKey: text('raw_key').notNull(),
  progressStage: text('progress_stage'),
  progressDone: integer('progress_done'),
  progressTotal: integer('progress_total'),
  segments: jsonb('segments'),
  report: jsonb('report'),
  error: text('error'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
})
