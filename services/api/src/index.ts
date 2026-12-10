import express from 'express'
import { authRouter } from './routes/auth.js'
import { usersRouter } from './routes/users.js'
import cookieParser from 'cookie-parser'
import { coursesRouter } from './routes/courses.js'
import { videosRouter } from './routes/videos.js'
import { requireAuth } from './middleware/auth.js'
import { consume } from './lib/bus.js'
import { handleVideoEvent } from './lib/videoEvents.js'
import './config.js'

const port = Number(process.env.PORT)

const app = express()

app.use(express.json())
app.use(cookieParser())
app.use(usersRouter)
app.use('/courses', coursesRouter)
app.use('/courses', requireAuth, videosRouter)

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' })
})

app.use(authRouter)

consume('api.events', handleVideoEvent).catch((err) =>
  console.error('RabbitMQ consumer not started', err),
)

app.listen(port, () => {
  console.log(`api on http://localhost:${port}`)
})