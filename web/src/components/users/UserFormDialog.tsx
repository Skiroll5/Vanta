import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import FormField from '@/components/common/FormField'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { api, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import type { ManagedUser, Role } from '@/lib/types'
import { roleItems } from './roles'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  user?: ManagedUser // set: edit this user; unset: add a new one
  onSaved: () => void
}

// Mounted only while the dialog is open, so the fields start fresh every time.
function UserForm({ user, onSaved, onClose }: Omit<Props, 'open' | 'onOpenChange'> & { onClose: () => void }) {
  const { user: me, updateUser } = useAuth()
  const [name, setName] = useState(user?.name ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [role, setRole] = useState<Role>(user?.role ?? 'student')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const isSelf = !!user && user.id === me?.id

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (user) {
        const { user: saved } = await api<{ user: ManagedUser }>(`/users/${user.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ name, email, role }),
        })
        // Editing yourself: keep the name in the menu and sidebar up to date.
        if (isSelf && me) updateUser({ ...me, name: saved.name, email: saved.email })
        toast.success(`Saved ${saved.name}`)
      } else {
        await api('/users', {
          method: 'POST',
          body: JSON.stringify({ name, email, role, password }),
        })
        toast.success(`Added ${name}`)
      }
      onSaved()
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <FormField
        label="Name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        required
        autoFocus
      />
      <FormField
        label="Email"
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
      />
      <div className="flex flex-col gap-1.5">
        <Label>Role</Label>
        <Select
          value={role}
          onValueChange={(v) => v && setRole(v as Role)}
          items={roleItems}
          disabled={isSelf}
        >
          <SelectTrigger className="w-full" aria-label="Role">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {roleItems.map((r) => (
              <SelectItem key={r.value} value={r.value}>
                {r.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {isSelf && (
          <p className="text-xs text-muted-foreground">
            You cannot change your own role.
          </p>
        )}
      </div>
      {!user && (
        <FormField
          label="Temporary password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint="At least 8 characters. They can change it on their profile."
          minLength={8}
          required
          autoComplete="new-password"
        />
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving...' : user ? 'Save changes' : 'Add user'}
        </Button>
      </DialogFooter>
    </form>
  )
}

export default function UserFormDialog({ open, onOpenChange, user, onSaved }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{user ? 'Edit user' : 'Add user'}</DialogTitle>
          <DialogDescription>
            {user
              ? 'Change this account’s name, email or role.'
              : 'Create an account. Share the temporary password with them.'}
          </DialogDescription>
        </DialogHeader>
        <UserForm
          user={user}
          onSaved={onSaved}
          onClose={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
