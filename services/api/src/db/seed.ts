import bcrypt from 'bcryptjs'
import { db, pool } from './index.js'
import { users } from './schema.js'

const passwordHash = await bcrypt.hash('password', 10)

await db
  .insert(users)
  .values([
    { email: 'admin@vanta.local', passwordHash, role: 'admin' },
    { email: 'viewer@vanta.local', passwordHash, role: 'viewer' },
  ])
  .onConflictDoNothing()

console.log('seeded')
await pool.end()