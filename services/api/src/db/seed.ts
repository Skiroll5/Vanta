import bcrypt from 'bcryptjs'
import { db, pool } from './index.js'
import { users } from './schema.js'

const passwordHash = await bcrypt.hash('password', 10)

await db
  .insert(users)
  .values([
    { email: 'admin@vanta.local', passwordHash, role: 'admin' },
    { email: 'teacher@vanta.local', passwordHash, role: 'teacher' },
    { email: 'student1@vanta.local', passwordHash, role: 'student' },
    { email: 'student2@vanta.local', passwordHash, role: 'student' },
  ])
  .onConflictDoNothing()

console.log('seeded')
await pool.end()