import type { NextFunction, Request, Response } from 'express'
import { jwtVerify } from 'jose'
import { jwtSecret, SESSION_COOKIE } from '../config.js'
import type { roleEnum } from '../db/schema.js'

export type Role = (typeof roleEnum.enumValues)[number]

declare global {
  namespace Express {
    interface Request {
      user?: { id: string; email: string; role: Role }
    }
  }
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
) {

  const token = req.cookies?.[SESSION_COOKIE]
  if (!token) {
    return res.status(401).json({ error: 'Not signed in' })
  }

  try {
    const { payload } = await jwtVerify(token, jwtSecret)
    req.user = {
      id: payload.sub as string,
      email: payload.email as string,
      role: payload.role as Role,
    }
    next()
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' })
  }
}

export function requireRole(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden' })
    }
    next()
  }
}