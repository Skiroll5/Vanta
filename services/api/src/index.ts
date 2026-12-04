import express from 'express'
import { authRouter } from './routes/auth.js'
import { usersRouter } from './routes/users.js'
import cookieParser from 'cookie-parser'
import { coursesRouter } from './routes/courses.js'
import './config.js'

const port = Number(process.env.PORT)

const app = express()

app.use(express.json())
app.use(cookieParser())
app.use(usersRouter)
app.use('/courses', coursesRouter)

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' })
})

app.use(authRouter)

app.listen(port, () => {
  console.log(`api on http://localhost:${port}`)
})