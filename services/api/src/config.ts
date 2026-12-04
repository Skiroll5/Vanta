import 'dotenv/config'

if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not set')

export const jwtSecret = new TextEncoder().encode(process.env.JWT_SECRET)

export const SESSION_COOKIE = 'vanta_session'