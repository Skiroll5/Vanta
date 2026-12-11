import { useState } from 'react'
import { toast } from 'sonner'
import FormField from '@/components/common/FormField'
import PageHeader from '@/components/common/PageHeader'
import UserAvatar from '@/components/common/UserAvatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { api, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import type { User } from '@/lib/types'

function PersonalDetails({ user }: { user: User }) {
  const { updateUser } = useAuth()
  const [name, setName] = useState(user.name)
  const [busy, setBusy] = useState(false)
  const unchanged = name.trim() === user.name

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      const data = await api<{ user: User }>('/me', {
        method: 'PATCH',
        body: JSON.stringify({ name: name.trim() }),
      })
      updateUser(data.user)
      toast.success('Profile updated')
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <CardHeader>
          <CardTitle>Personal details</CardTitle>
          <CardDescription>How you appear to teachers and classmates.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FormField
            label="Full name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            required
          />
          <FormField
            label="Email"
            value={user.email}
            readOnly
            disabled
            hint="Your email is your sign-in and cannot be changed."
          />
          <FormField
            label="Role"
            value={user.role}
            readOnly
            disabled
            className="capitalize"
          />
        </CardContent>
        <CardFooter>
          <Button type="submit" disabled={busy || unchanged || !name.trim()}>
            {busy ? 'Saving...' : 'Save changes'}
          </Button>
        </CardFooter>
      </form>
    </Card>
  )
}

function ChangePassword() {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)

  const nextError =
    next.length > 0 && next.length < 8 ? 'Use at least 8 characters.' : undefined
  const confirmError =
    confirm.length > 0 && confirm !== next
      ? 'The passwords do not match.'
      : undefined
  const valid = current && next.length >= 8 && next === confirm

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      await api('/me/password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      })
      toast.success('Password changed')
      setCurrent('')
      setNext('')
      setConfirm('')
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <CardHeader>
          <CardTitle>Change password</CardTitle>
          <CardDescription>Choose a new password for signing in.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FormField
            label="Current password"
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
          <FormField
            label="New password"
            type="password"
            autoComplete="new-password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            hint="At least 8 characters."
            error={nextError}
          />
          <FormField
            label="Confirm new password"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            error={confirmError}
          />
        </CardContent>
        <CardFooter>
          <Button type="submit" disabled={busy || !valid}>
            {busy ? 'Changing...' : 'Change password'}
          </Button>
        </CardFooter>
      </form>
    </Card>
  )
}

export default function Profile() {
  const { user } = useAuth()
  if (!user) return null

  return (
    <>
      <PageHeader title="Profile" description="Manage your account." />

      <div className="mb-6 flex items-center gap-4">
        <UserAvatar name={user.name} size="lg" className="size-16 text-lg" />
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold tracking-tight">
            {user.name}
          </p>
          <p className="truncate text-sm text-muted-foreground">{user.email}</p>
        </div>
        <Badge variant="secondary" className="ml-2 capitalize">
          {user.role}
        </Badge>
      </div>

      <div className="grid max-w-4xl gap-6 lg:grid-cols-2">
        <PersonalDetails user={user} />
        <ChangePassword />
      </div>
    </>
  )
}
