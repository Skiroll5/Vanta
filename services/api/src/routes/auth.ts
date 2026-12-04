import bcrypt from 'bcryptjs'
import { eq } from 'drizzle-orm'
import { Router } from 'express'
import { SignJWT } from 'jose'
import { db } from '../db/index.js'
import { users } from '../db/schema.js'

if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not set')
const secret = new TextEncoder().encode(process.env.JWT_SECRET)

export const authRouter = Router()

authRouter.post('/login', async (req, res) => {
  const { email, password } = req.body ?? {}
  if (typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'email and password are required' })
  }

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
    .sign(secret)

  res.json({ token, user: { email: user.email, role: user.role } })
})