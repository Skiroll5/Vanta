import type { NextFunction, Request, Response } from 'express'
import { jwtVerify } from 'jose'
import { jwtSecret } from '../config.js'

export type Role = 'admin' | 'viewer'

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
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing token' })
  }

  try {
    const { payload } = await jwtVerify(header.slice(7), jwtSecret)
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