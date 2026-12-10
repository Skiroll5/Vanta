import { eq, and } from 'drizzle-orm'
import { Router } from 'express'
import multer from 'multer'
import { randomUUID } from 'node:crypto'
import { rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { z } from 'zod'
import { db } from '../db/index.js'
import { videos } from '../db/schema.js'
import { publish } from '../lib/bus.js'
import { parseBody } from '../lib/parseBody.js'
import { saveRaw } from '../lib/storage.js'
import { requireRole } from '../middleware/auth.js'
import { findManageable, isEnrolled, isUuid } from './courses.js'

export const videosRouter = Router()

const titleBody = z.object({
  title: z
    .string({ error: 'Title is required' })
    .trim()
    .min(1, 'Title is required')
    .max(120, 'Title must be at most 120 characters'),
})

// Multer streams the upload to a temp file; 1 GB limit.
const upload = multer({
  dest: path.join(os.tmpdir(), 'vanta-uploads'),
  limits: { fileSize: 1024 ** 3 },
})

const publicColumns = {
  id: videos.id,
  title: videos.title,
  status: videos.status,
  progressStage: videos.progressStage,
  progressDone: videos.progressDone,
  progressTotal: videos.progressTotal,
  error: videos.error,
  createdAt: videos.createdAt,
}

videosRouter.post(
  '/:id/videos',
  requireRole('admin', 'teacher'),
  upload.single('file'),
  async (req, res) => {
    try {
      // Order matters: the permission check comes before we keep the file.
      const course = await findManageable(String(req.params.id), req.user!)
      if (!course) return res.status(404).json({ error: 'Course not found' })

      const file = req.file
      const body = parseBody(titleBody, req.body, res)
      if (!body) return
      if (!file || !file.mimetype.startsWith('video/')) {
        return res.status(400).json({ error: 'Upload a video file' })
      }

      const id = randomUUID()
      const rawKey = await saveRaw(id, file.path, path.extname(file.originalname))
      const [video] = await db
        .insert(videos)
        .values({ id, courseId: course.id, title: body.title, rawKey })
        .returning(publicColumns)

      // tag: 4 bits of the video id, embedded in the watermark
      const tag = parseInt(id.slice(0, 2), 16) % 16
      await publish('commands', 'ingest.video', {
        video_id: id,
        raw_key: rawKey,
        tag,
        user_id: req.user!.id,
      })
      res.status(201).json({ video })
    } finally {
      // multer left a temp file; remove it on success and on every early return
      if (req.file) await rm(req.file.path, { force: true })
    }
  },
)

videosRouter.get('/:id/videos', async (req, res) => {
  const user = req.user!
  const courseId = String(req.params.id)
  const course = await findManageable(courseId, user)

  // Managers see everything, enrolled students only finished videos.
  if (
    !course &&
    !(isUuid(courseId) && user.role === 'student' && (await isEnrolled(courseId, user.id)))
  ) {
    return res.status(404).json({ error: 'Course not found' })
  }
  const rows = await db
    .select(publicColumns)
    .from(videos)
    .where(
      course
        ? eq(videos.courseId, course.id)
        : and(eq(videos.courseId, courseId), eq(videos.status, 'ready')),
    )
    .orderBy(videos.createdAt)
  res.json({ videos: rows })
})
