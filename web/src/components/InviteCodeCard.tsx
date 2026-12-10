import { useState } from 'react'
import { Check, Copy, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { api } from '@/lib/api'

function format(code: string) {
  return `${code.slice(0, 4)}-${code.slice(4)}`
}

export default function InviteCodeCard({
  courseId,
  code,
  onChange,
}: {
  courseId: string
  code: string
  onChange: (code: string) => void
}) {
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function copy() {
    await navigator.clipboard.writeText(format(code))
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  async function regenerate() {
    if (
      !window.confirm(
        'Generate a new code? The current code will stop working.',
      )
    ) {
      return
    }
    setBusy(true)
    setError('')
    try {
      const data = await api<{ inviteCode: string }>(
        `/courses/${courseId}/invite-code`,
        { method: 'POST' },
      )
      onChange(data.inviteCode)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not regenerate code')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Invitation code</CardTitle>
        <CardDescription>
          Share this code with your students. They enter it on the Courses page
          to join.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <code className="rounded-lg border bg-muted px-3 py-1.5 font-mono text-lg tracking-widest">
            {format(code)}
          </code>
          <Button variant="outline" onClick={copy}>
            {copied ? <Check /> : <Copy />}
            {copied ? 'Copied' : 'Copy'}
          </Button>
          <Button variant="ghost" onClick={regenerate} disabled={busy}>
            <RefreshCw />
            Regenerate
          </Button>
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  )
}
