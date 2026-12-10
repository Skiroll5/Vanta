import { Router } from 'express'
import { db } from '../db/index.js'
import { users } from '../db/schema.js'
import { requireAuth, requireRole } from '../middleware/auth.js'

export const usersRouter = Router()

usersRouter.get('/users', requireAuth, requireRole('admin'), async (_req, res) => {
  const rows = await db
    .select({
      id: users.id,
      email: users.email,
      role: users.role,
      createdAt: users.createdAt,
    })
    .from(users)
  res.json({ users: rows })
})
