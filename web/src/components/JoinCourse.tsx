import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { api } from '@/lib/api'

export default function JoinCourse({ onJoined }: { onJoined: () => void }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setMessage('')
    setBusy(true)
    try {
      const data = await api<{ course: { id: string; title: string } }>(
        '/courses/join',
        { method: 'POST', body: JSON.stringify({ code }) },
      )
      setMessage(`You joined "${data.course.title}".`)
      setCode('')
      onJoined()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join course')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="mb-6 max-w-xl">
      <CardHeader>
        <CardTitle>Join a course</CardTitle>
        <CardDescription>
          Enter the invitation code your teacher gave you.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="flex gap-2">
          <Input
            aria-label="Invitation code"
            placeholder="ABCD-2345"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            maxLength={32}
            className="font-mono uppercase"
          />
          <Button type="submit" disabled={!code.trim() || busy}>
            Join
          </Button>
        </form>
        {error && <p className="mt-2 text-sm text-destructive">{error}</p>}
        {message && <p className="mt-2 text-sm text-primary">{message}</p>}
      </CardContent>
    </Card>
  )
}
