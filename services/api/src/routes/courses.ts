import { and, eq } from 'drizzle-orm'
import { Router } from 'express'
import { db } from '../db/index.js'
import { courses, enrollments, users } from '../db/schema.js'
import { requireAuth, requireRole } from '../middleware/auth.js'

export const coursesRouter = Router()

coursesRouter.use(requireAuth)

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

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
    if (!uuidPattern.test(id)) return null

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
    const { title, description = '', teacherId } = req.body ?? {}
    if (typeof title !== 'string' || !title.trim()) {
        return res.status(400).json({ error: 'title is required' })
    }
    if (typeof description !== 'string') {
        return res.status(400).json({ error: 'description must be text' })
    }

    const user = req.user!
    let ownerId = user.id

    if (user.role === 'admin') {
        if (typeof teacherId !== 'string' || !uuidPattern.test(teacherId)) {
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
        .values({ title: title.trim(), description, teacherId: ownerId })
        .returning()
    res.status(201).json({ course })
})

coursesRouter.get('/:id', async (req, res) => {
    const user = req.user!
    const id = req.params.id
    if (!uuidPattern.test(id)) {
        return res.status(404).json({ error: 'Course not found' })
    }

    const [course] = await db
        .select(columns)
        .from(courses)
        .innerJoin(users, eq(courses.teacherId, users.id))
        .where(eq(courses.id, id))

    let allowed = false
    if (course) {
        if (user.role === 'admin') allowed = true
        else if (user.role === 'teacher') allowed = course.teacherId === user.id
        else {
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
    res.json({ course })
})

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

coursesRouter.post(
    '/:id/enrollments',
    requireRole('admin', 'teacher'),
    async (req, res) => {
        const course = await findManageable(String(req.params.id), req.user!)
        if (!course) return res.status(404).json({ error: 'Course not found' })

        const { studentId } = req.body ?? {}
        if (typeof studentId !== 'string' || !uuidPattern.test(studentId)) {
            return res.status(400).json({ error: 'studentId is required' })
        }

        const [student] = await db
            .select({ id: users.id })
            .from(users)
            .where(and(eq(users.id, studentId), eq(users.role, 'student')))
        if (!student) {
            return res.status(400).json({ error: 'studentId must be a student' })
        }

        await db
            .insert(enrollments)
            .values({ courseId: course.id, studentId: student.id })
            .onConflictDoNothing()
        res.status(201).json({ ok: true })
    },
)

coursesRouter.delete(
    '/:id/enrollments/:studentId',
    requireRole('admin', 'teacher'),
    async (req, res) => {
        const course = await findManageable(String(req.params.id), req.user!)
        if (!course) return res.status(404).json({ error: 'Course not found' })

        await db
            .delete(enrollments)
            .where(
                and(
                    eq(enrollments.courseId, course.id),
                    eq(enrollments.studentId, String(req.params.studentId)),
                ),
            )
        res.status(204).end()
    },
)