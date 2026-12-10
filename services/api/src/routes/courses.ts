import { and, eq } from 'drizzle-orm'
import { Router } from 'express'
import { db } from '../db/index.js'
import { courses, enrollments, users } from '../db/schema.js'
import { generateInviteCode, normalizeInviteCode } from '../lib/inviteCode.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { z } from 'zod'

export const coursesRouter = Router()

coursesRouter.use(requireAuth)

const isUuid = (value: string) => z.uuid().safeParse(value).success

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

async function findManageable(
    id: string,
    user: NonNullable<Express.Request['user']>,
) {
    if (!isUuid(id)) return null

    const [course] = await db
        .select({ id: courses.id, teacherId: courses.teacherId })
        .from(courses)
        .where(eq(courses.id, id))
    if (!course) return null

    const isOwner = user.role === 'teacher' && course.teacherId === user.id
    return user.role === 'admin' || isOwner ? course : null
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

    const rows = await db
        .select(columns)
        .from(courses)
        .innerJoin(users, eq(courses.teacherId, users.id))
        .innerJoin(enrollments, eq(enrollments.courseId, courses.id))
        .where(eq(enrollments.studentId, user.id))
    res.json({ courses: rows })
})

coursesRouter.post('/', requireRole('admin', 'teacher'), async (req, res) => {
    const parsed = createCourseBody.safeParse(req.body)
    if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0].message })
    }

    const { title, description, teacherId } = parsed.data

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
    const parsed = joinBody.safeParse(req.body)
    if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0].message })
    }

    const code = normalizeInviteCode(parsed.data.code)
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

    let allowed = false
    let canManage = false
    if (course) {
        if (user.role === 'admin') {
            allowed = true
            canManage = true
        } else if (user.role === 'teacher') {
            allowed = course.teacherId === user.id
            canManage = allowed
        } else {
            const [row] = await db
                .select({ id: enrollments.id })
                .from(enrollments)
                .where(
                    and(eq(enrollments.courseId, id), eq(enrollments.studentId, user.id)),
                )
            allowed = !!row
        }
    }

    if (!course || !allowed) {
        return res.status(404).json({ error: 'Course not found' })
    }

    // Only the owner or an admin may see the invitation code.
    if (canManage) return res.json({ course })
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