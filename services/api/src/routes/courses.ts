import { and, eq } from 'drizzle-orm'
import { Router } from 'express'
import { db } from '../db/index.js'
import { courses, enrollments, users } from '../db/schema.js'
import { generateInviteCode, normalizeInviteCode } from '../lib/inviteCode.js'
import { parseBody } from '../lib/parseBody.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { z } from 'zod'

export const coursesRouter = Router()

coursesRouter.use(requireAuth)

export const isUuid = (value: string) => z.uuid().safeParse(value).success

const joinBody = z.object({
    code: z
        .string({ error: 'Invitation code is required' })
        .trim()
        .min(1, 'Invitation code is required')
        .max(32, 'Invitation code is too long'),
})

const createCourseBody = z.object({
    title: z
        .string({ error: 'Title is required' })
        .trim()
        .min(1, 'Title is required')
        .max(120, 'Title must be at most 120 characters'),
    description: z
        .string({ error: 'Description must be text' })
        .trim()
        .max(2000, 'Description must be at most 2000 characters')
        .default(''),
    teacherId: z.uuid({ error: 'teacherId must be a valid id' }).optional(),
})

const columns = {
    id: courses.id,
    title: courses.title,
    description: courses.description,
    teacherId: courses.teacherId,
    teacherEmail: users.email,
    createdAt: courses.createdAt,
}

type User = NonNullable<Express.Request['user']>

// Admins manage every course; a teacher manages the courses they own.
function canManage(user: User, teacherId: string) {
    return (
        user.role === 'admin' ||
        (user.role === 'teacher' && teacherId === user.id)
    )
}

export async function isEnrolled(courseId: string, studentId: string) {
    const [row] = await db
        .select({ id: enrollments.id })
        .from(enrollments)
        .where(
            and(
                eq(enrollments.courseId, courseId),
                eq(enrollments.studentId, studentId),
            ),
        )
    return !!row
}

// The course, if it exists and this user may manage it.
export async function findManageable(id: string, user: User) {
    if (!isUuid(id)) return null

    const [course] = await db
        .select({ id: courses.id, teacherId: courses.teacherId })
        .from(courses)
        .where(eq(courses.id, id))
    return course && canManage(user, course.teacherId) ? course : null
}

coursesRouter.get('/', async (req, res) => {
    const user = req.user!

    const withTeacher = db
        .select(columns)
        .from(courses)
        .innerJoin(users, eq(courses.teacherId, users.id))

    if (user.role === 'admin') {
        return res.json({ courses: await withTeacher })
    }
    if (user.role === 'teacher') {
        return res.json({
            courses: await withTeacher.where(eq(courses.teacherId, user.id)),
        })
    }

    // A student sees only the courses they joined.
    const rows = await withTeacher
        .innerJoin(enrollments, eq(enrollments.courseId, courses.id))
        .where(eq(enrollments.studentId, user.id))
    res.json({ courses: rows })
})

coursesRouter.post('/', requireRole('admin', 'teacher'), async (req, res) => {
    const body = parseBody(createCourseBody, req.body, res)
    if (!body) return
    const { title, description, teacherId } = body

    const user = req.user!
    let ownerId = user.id

    if (user.role === 'admin') {
        if (!teacherId) {
            return res.status(400).json({ error: 'teacherId is required' })
        }
        const [teacher] = await db
            .select({ id: users.id })
            .from(users)
            .where(and(eq(users.id, teacherId), eq(users.role, 'teacher')))
        if (!teacher) {
            return res.status(400).json({ error: 'teacherId must be a teacher' })
        }
        ownerId = teacher.id
    }

    const [course] = await db
        .insert(courses)
        .values({
            title,
            description,
            teacherId: ownerId,
            inviteCode: generateInviteCode(),
        })
        .returning()
    res.status(201).json({ course })
})

// A student joins a course by entering its invitation code.
coursesRouter.post('/join', requireRole('student'), async (req, res) => {
    const body = parseBody(joinBody, req.body, res)
    if (!body) return

    const code = normalizeInviteCode(body.code)
    const [course] = await db
        .select({ id: courses.id, title: courses.title })
        .from(courses)
        .where(eq(courses.inviteCode, code))
    if (!course) {
        return res.status(404).json({ error: 'Invalid invitation code' })
    }

    await db
        .insert(enrollments)
        .values({ courseId: course.id, studentId: req.user!.id })
        .onConflictDoNothing()
    res.json({ course })
})

coursesRouter.get('/:id', async (req, res) => {
    const user = req.user!
    const id = req.params.id
    if (!isUuid(id)) {
        return res.status(404).json({ error: 'Course not found' })
    }

    const [course] = await db
        .select({ ...columns, inviteCode: courses.inviteCode })
        .from(courses)
        .innerJoin(users, eq(courses.teacherId, users.id))
        .where(eq(courses.id, id))

    // 404, not 403, so outsiders cannot tell which course ids exist.
    const manager = !!course && canManage(user, course.teacherId)
    const allowed =
        manager || (user.role === 'student' && (await isEnrolled(id, user.id)))
    if (!course || !allowed) {
        return res.status(404).json({ error: 'Course not found' })
    }

    // Only the owner or an admin may see the invitation code.
    if (manager) return res.json({ course })
    const { inviteCode: _hidden, ...publicCourse } = course
    res.json({ course: publicCourse })
})

// Replaces the invitation code. The old one stops working immediately.
coursesRouter.post(
    '/:id/invite-code',
    requireRole('admin', 'teacher'),
    async (req, res) => {
        const course = await findManageable(String(req.params.id), req.user!)
        if (!course) return res.status(404).json({ error: 'Course not found' })

        const [updated] = await db
            .update(courses)
            .set({ inviteCode: generateInviteCode() })
            .where(eq(courses.id, course.id))
            .returning({ inviteCode: courses.inviteCode })
        res.json({ inviteCode: updated.inviteCode })
    },
)

coursesRouter.get(
    '/:id/students',
    requireRole('admin', 'teacher'),
    async (req, res) => {
        const course = await findManageable(String(req.params.id), req.user!)
        if (!course) return res.status(404).json({ error: 'Course not found' })

        const students = await db
            .select({
                id: users.id,
                email: users.email,
                enrolledAt: enrollments.enrolledAt,
            })
            .from(enrollments)
            .innerJoin(users, eq(enrollments.studentId, users.id))
            .where(eq(enrollments.courseId, course.id))
        res.json({ students })
    },
)

coursesRouter.delete(
    '/:id/enrollments/:studentId',
    requireRole('admin', 'teacher'),
    async (req, res) => {
        const course = await findManageable(String(req.params.id), req.user!)
        if (!course) return res.status(404).json({ error: 'Course not found' })

        const studentId = String(req.params.studentId)
        if (!isUuid(studentId)) {
            return res.status(400).json({ error: 'studentId must be a valid id' })
        }

        await db
            .delete(enrollments)
            .where(
                and(
                    eq(enrollments.courseId, course.id),
                    eq(enrollments.studentId, studentId),
                ),
            )
        res.status(204).end()
    },
)