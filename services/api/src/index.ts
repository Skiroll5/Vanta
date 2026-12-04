import express from 'express'
import { authRouter } from './routes/auth.js'
import { usersRouter } from './routes/users.js'

const app = express()

app.use(express.json())
app.use(usersRouter)

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' })
})

app.use(authRouter)

app.listen(3001, () => {
  console.log('auth service on http://localhost:3001')
})