import { useEffect, useState } from 'react'
import { Play, Upload } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { api, errorMessage } from '@/lib/api'
import { useApi } from '@/lib/useApi'
import VideoPlayer from '@/components/VideoPlayer'

type Video = {
  id: string
  title: string
  status: 'uploaded' | 'processing' | 'ready' | 'failed'
  progressStage: string | null
  progressDone: number | null
  progressTotal: number | null
  error: string | null
}

function StatusBadge({ video }: { video: Video }) {
  if (video.status === 'ready') return <Badge>Ready</Badge>
  if (video.status === 'failed') {
    return <Badge variant="destructive">Failed</Badge>
  }
  if (video.status === 'uploaded') return <Badge variant="outline">Queued</Badge>
  const { progressStage: stage, progressDone: done, progressTotal: total } = video
  return (
    <Badge variant="secondary">
      {stage ? `${stage} ${done}/${total}` : 'Processing'}
    </Badge>
  )
}

export default function CourseVideos({
  courseId,
  canManage,
}: {
  courseId: string
  canManage: boolean
}) {
  const { data, error: loadError, reload } = useApi<{ videos: Video[] }>(
    `/courses/${courseId}/videos`,
  )
  const videos = data?.videos
  const [title, setTitle] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [watching, setWatching] = useState<Video | null>(null)

  // Poll only while the worker may still change something.
  const working = videos?.some(
    (v) => v.status === 'uploaded' || v.status === 'processing',
  )
  useEffect(() => {
    if (!working) return
    const timer = setInterval(reload, 2000)
    return () => clearInterval(timer)
  }, [working])

  async function upload(e: React.SyntheticEvent) {
    e.preventDefault()
    if (!file) return
    const form = new FormData()
    form.append('title', title)
    form.append('file', file)
    setBusy(true)
    setUploadError('')
    try {
      await api(`/courses/${courseId}/videos`, { method: 'POST', body: form })
      setTitle('')
      setFile(null)
      reload()
    } catch (err) {
      setUploadError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {canManage && (
        <Card>
          <CardHeader>
            <CardTitle>Upload video</CardTitle>
            <CardDescription>
              The video is watermarked after upload, which takes a few minutes.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={upload} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="video-title">Title</Label>
                <Input
                  id="video-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="video-file">Video file</Label>
                <Input
                  id="video-file"
                  type="file"
                  accept="video/*"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  required
                />
              </div>
              {uploadError && (
                <p className="text-sm text-destructive">{uploadError}</p>
              )}
              <Button type="submit" className="w-fit" disabled={busy || !file}>
                <Upload />
                {busy ? 'Uploading...' : 'Upload'}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Videos</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {loadError && <p className="text-sm text-destructive">{loadError}</p>}
          {!videos && !loadError && (
            <p className="text-sm text-muted-foreground">Loading...</p>
          )}
          {videos && videos.length === 0 && (
            <p className="text-sm text-muted-foreground">No videos yet.</p>
          )}
          {videos && videos.length > 0 && (
            <div className="rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Title</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {videos.map((v) => (
                    <TableRow key={v.id}>
                      <TableCell>{v.title}</TableCell>
                      <TableCell>
                        <StatusBadge video={v} />
                        {v.error && (
                          <span className="ml-2 text-sm text-destructive">
                            {v.error}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        {v.status === 'ready' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setWatching(v)}
                          >
                            <Play />
                            Watch
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {watching && (
        <Card>
          <CardHeader>
            <CardTitle>{watching.title}</CardTitle>
          </CardHeader>
          <CardContent>
            <VideoPlayer key={watching.id} videoId={watching.id} />
          </CardContent>
        </Card>
      )}
    </>
  )
}
