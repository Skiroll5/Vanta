import { and, eq, ne } from 'drizzle-orm'
import { db } from '../db/index.js'
import { videos } from '../db/schema.js'
import type { Message } from './bus.js'

// Applies the worker's events to the videos table. Safe to run twice
// (RabbitMQ may redeliver): a video that is already ready is left alone.
export async function handleVideoEvent({ type, data }: Message) {
  const notReady = and(eq(videos.id, data.video_id), ne(videos.status, 'ready'))

  if (type === 'video.progress') {
    await db
      .update(videos)
      .set({
        status: 'processing',
        progressStage: data.stage,
        progressDone: data.done,
        progressTotal: data.total,
      })
      .where(notReady)
  } else if (type === 'video.ready') {
    await db
      .update(videos)
      .set({ status: 'ready', segments: data.segments, report: data.report })
      .where(notReady)
  } else if (type === 'video.failed') {
    await db
      .update(videos)
      .set({ status: 'failed', error: data.error })
      .where(notReady)
  }
}
