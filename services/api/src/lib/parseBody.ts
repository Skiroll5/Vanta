import type { Response } from 'express'
import { z } from 'zod'

// Validates a request body against a zod schema. On failure it sends
// 400 with the first problem and returns null, so the route just returns.
export function parseBody<T extends z.ZodType>(
  schema: T,
  body: unknown,
  res: Response,
): z.output<T> | null {
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0].message })
    return null
  }
  return parsed.data
}
