import bcrypt from 'bcryptjs'
import { eq } from 'drizzle-orm'
import { Router } from 'express'
import { SignJWT } from 'jose'
import { db } from '../db/index.js'
import { users } from '../db/schema.js'
import { jwtSecret, SESSION_COOKIE } from '../config.js'
import { requireAuth } from '../middleware/auth.js'
import { z } from 'zod'

export const authRouter = Router()

const loginBody = z.object({
  email: z
    .string({ error: 'Email is required' })
    .trim()
    .toLowerCase()
    .min(1, 'Email is required'),
  password: z
    .string({ error: 'Password is required' })
    .min(1, 'Password is required'),
})

authRouter.post('/login', async (req, res) => {
  const parsed = loginBody.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0].message })
  }
  const { email, password } = parsed.data

  const [user] = await db.select().from(users).where(eq(users.email, email))
  const valid = user && (await bcrypt.compare(password, user.passwordHash))
  if (!user || !valid) {
    return res.status(401).json({ error: 'Invalid email or password' })
  }

  const token = await new SignJWT({ email: user.email, role: user.role })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(jwtSecret)

  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 60 * 60 * 1000,
  })
  res.json({ user: { id: user.id, email: user.email, role: user.role } })
})

authRouter.post('/logout', (_req, res) => {
  res.clearCookie(SESSION_COOKIE)
  res.status(204).end()
})

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user })
})