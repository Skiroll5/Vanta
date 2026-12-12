import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Loader2, ScanSearch, ShieldAlert } from 'lucide-react'
import UserAvatar from '@/components/common/UserAvatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api, errorMessage } from '@/lib/api'
import { formatDate, formatRelative } from '@/lib/format'
import type { ViewingSession } from '@/lib/types'

// Look up the code the player draws on screen (K7Q-M4XP): when a leak is a camera recording, the invisible
// watermark may not survive but this code usually does. Shows whose viewing session it was.
export default function CodeLookup() {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [found, setFound] = useState<ViewingSession | null>(null)

  async function lookUp(e: FormEvent) {
    e.preventDefault()
    if (!code.trim()) return
    setBusy(true)
    setError(null)
    setFound(null)
    try {
      const r = await api<{ session: ViewingSession }>(`/viewing-sessions/${encodeURIComponent(code.trim())}`)
      setFound(r.session)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mb-6 flex flex-col gap-4 rounded-xl border bg-card p-5">
      <div>
        <h2 className="font-semibold tracking-tight">Look up an on-screen code</h2>
        <p className="text-sm text-muted-foreground">
          The player shows each viewer a code over the lecture. If a recording shows one, enter it here.
        </p>
      </div>
      <form onSubmit={lookUp} className="flex max-w-md gap-2">
        <Input
          aria-label="On-screen code"
          placeholder="K7Q-M4XP"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="font-mono uppercase"
          maxLength={12}
        />
        <Button type="submit" disabled={busy || !code.trim()}>
          {busy ? <Loader2 className="animate-spin" /> : <ScanSearch />}
          Look up
        </Button>
      </form>

      {error && <p className="text-sm text-destructive">{error}</p>}
      {found && (
        <div className="flex flex-col gap-3 rounded-lg border bg-muted/40 p-4">
          <div className="flex items-center gap-3">
            <UserAvatar name={found.viewer.name} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{found.viewer.name}</p>
              <p className="truncate text-sm text-muted-foreground">{found.viewer.email}</p>
            </div>
            <Badge variant="outline" className="capitalize">
              {found.viewer.role}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Watched{' '}
            <Link to={`/courses/${found.course.id}/lectures/${found.video.id}`} className="font-medium text-foreground hover:underline">
              {found.video.title}
            </Link>{' '}
            in{' '}
            <Link to={`/courses/${found.course.id}`} className="font-medium text-foreground hover:underline">
              {found.course.title}
            </Link>
            , session started {formatRelative(found.startedAt)} ({formatDate(found.startedAt)}).
          </p>
          {found.tampering > 0 && (
            <p className="flex items-center gap-2 text-sm text-amber-600 dark:text-amber-400">
              <ShieldAlert className="size-4 shrink-0" />
              The player reported its code hidden or covered {found.tampering}{' '}
              {found.tampering === 1 ? 'time' : 'times'} in this session.
            </p>
          )}
        </div>
      )}
    </section>
  )
}
