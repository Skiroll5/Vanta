import { useEffect, useState } from 'react'
import { Search } from 'lucide-react'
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
import { api, errorMessage } from '@/lib/api'
import { useApi } from '@/lib/useApi'

type Verdict = {
  verdict: 'IDENTIFIED' | 'INCONCLUSIVE'
  first_seen: string // when that person first streamed the video (ISO)
  student: string // the person's email and role, e.g. "a@b.c (teacher)"
  posterior: number
  match: [number, number] // [positions where the best code agrees, positions observed]
  shortlist: [string, number][] // [email, probability], best first
  tag: number
  clock: { locked: boolean; rate: number; offset: number; matches: number; windows: number }
}

type Case = {
  id: string
  status: 'queued' | 'processing' | 'done' | 'failed'
  progressStage: string | null
  progressDone: number | null
  progressTotal: number | null
  videoTitle: string | null // null for cases from before videos were recorded
  verdict: Verdict | null
  error: string | null
  createdAt: string
}

function CaseResult({ c }: { c: Case }) {
  if (c.status === 'failed') {
    return <p className="text-sm text-destructive">Failed: {c.error}</p>
  }
  if (c.status !== 'done' || !c.verdict) {
    const stage = c.progressStage ? `${c.progressStage} ${c.progressDone}/${c.progressTotal}` : 'Queued'
    return <Badge variant="secondary">{stage}</Badge>
  }
  const v = c.verdict
  const clock = v.clock
  return (
    <div className="flex flex-col gap-1 text-sm">
      {v.verdict === 'IDENTIFIED' ? (
        <div>
          <Badge>Identified</Badge>{' '}
          <b>{v.student}</b>{' '}
          ({(v.posterior * 100).toFixed(1)}%)
          {v.first_seen && ` · streamed ${new Date(v.first_seen).toLocaleString()}`}
        </div>
      ) : (
        <div>
          <Badge variant="outline">Inconclusive</Badge> not enough evidence to name one student
        </div>
      )}
      {v.match && ( // cases from before this check have no match field
        <div className="text-muted-foreground">
          {v.match[0]} / {v.match[1]} positions match the best candidate
        </div>
      )}
      <div className="text-muted-foreground">
        {v.shortlist.slice(0, 3).map(([email, p]) => `${email} ${(p * 100).toFixed(1)}%`).join(' · ')}
      </div>
      <div className="text-muted-foreground">
        {clock.locked
          ? `Clock fit: rate ${clock.rate}x, offset ${clock.offset} s, ${clock.matches}/${clock.windows} windows, video tag ${v.tag}`
          : 'Clock fit: not locked (recording too short or too damaged)'}
      </div>
    </div>
  )
}

export default function LeakInvestigation({ courseId }: { courseId: string }) {
  const { data, error: loadError, reload } = useApi<{ cases: Case[] }>(`/courses/${courseId}/cases`)
  const cases = data?.cases
  const { data: videoData } = useApi<{ videos: { id: string; title: string; status: string }[] }>(
    `/courses/${courseId}/videos`,
  )
  const readyVideos = videoData?.videos.filter((v) => v.status === 'ready') ?? []
  const [videoId, setVideoId] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [uploadError, setUploadError] = useState('')

  // Poll only while the worker may still change something.
  const working = cases?.some((c) => c.status === 'queued' || c.status === 'processing')
  useEffect(() => {
    if (!working) return
    const timer = setInterval(reload, 2000)
    return () => clearInterval(timer)
  }, [working])

  async function open(e: React.SyntheticEvent) {
    e.preventDefault()
    if (!file || !videoId) return
    const form = new FormData()
    form.append('video_id', videoId)
    form.append('file', file)
    setBusy(true)
    setUploadError('')
    try {
      await api(`/courses/${courseId}/cases`, { method: 'POST', body: form })
      setFile(null)
      reload()
    } catch (err) {
      setUploadError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Leak investigation</CardTitle>
        <CardDescription>
          Upload a leaked recording to find which person's stream it came from. This takes a few minutes.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <form onSubmit={open} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="leak-video">Video it was recorded from</Label>
            <select
              id="leak-video"
              value={videoId}
              onChange={(e) => setVideoId(e.target.value)}
              required
              className="h-9 rounded-md border bg-transparent px-3 text-sm"
            >
              <option value="">Choose a video</option>
              {readyVideos.map((v) => (
                <option key={v.id} value={v.id}>{v.title}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="leak-file">Leaked recording</Label>
            <Input
              id="leak-file"
              type="file"
              accept="video/*"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              required
            />
          </div>
          {uploadError && <p className="text-sm text-destructive">{uploadError}</p>}
          <Button type="submit" className="w-fit" disabled={busy || !file || !videoId}>
            <Search />
            {busy ? 'Uploading...' : 'Investigate'}
          </Button>
        </form>
        {loadError && <p className="text-sm text-destructive">{loadError}</p>}
        {cases?.map((c) => (
          <div key={c.id} className="rounded-lg border p-3">
            <div className="mb-1 text-xs text-muted-foreground">{new Date(c.createdAt).toLocaleString()}{c.videoTitle && ` · ${c.videoTitle}`}</div>
            <CaseResult c={c} />
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
