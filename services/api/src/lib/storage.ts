import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { Upload } from '@aws-sdk/lib-storage'
import { createReadStream } from 'node:fs'
import type { Readable } from 'node:stream'

// File storage: an S3 bucket (SeaweedFS). Everything else refers to files by key
// (like `raw/<id>.mp4`), so only this file knows about S3.
const bucket = process.env.S3_BUCKET ?? 'vanta'
const s3 = new S3Client({
  endpoint: process.env.S3_ENDPOINT ?? 'http://localhost:8333',
  region: 'us-east-1', // required by the SDK, SeaweedFS ignores it
  forcePathStyle: true, // http://host/bucket/key instead of http://bucket.host/key
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY ?? '',
    secretAccessKey: process.env.S3_SECRET_KEY ?? '',
  },
})

// Streams an uploaded temp file into the bucket and returns its key.
// `Upload` splits big files into parts, so a 1 GB video never sits in memory.
export async function saveRaw(videoId: string, tempPath: string, ext: string) {
  const key = `raw/${videoId}${ext}`
  await new Upload({
    client: s3,
    params: { Bucket: bucket, Key: key, Body: createReadStream(tempPath) },
  }).done()
  return key
}

export async function readStream(key: string) {
  const object = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }))
  return object.Body as Readable
}
