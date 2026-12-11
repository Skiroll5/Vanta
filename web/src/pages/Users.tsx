import { useState } from 'react'
import { Plus, Search, UserX } from 'lucide-react'
import { toast } from 'sonner'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import EmptyState from '@/components/common/EmptyState'
import PageHeader from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { roleItems } from '@/components/users/roles'
import UserFormDialog from '@/components/users/UserFormDialog'
import UsersTable from '@/components/users/UsersTable'
import { api } from '@/lib/api'
import type { ManagedUser } from '@/lib/types'
import { useApi } from '@/lib/useApi'

const roleFilters = [{ value: 'all', label: 'All roles' }, ...roleItems]

export default function Users() {
  const { data, error, reload } = useApi<{ users: ManagedUser[] }>('/users')
  const [search, setSearch] = useState('')
  const [role, setRole] = useState('all')
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<ManagedUser | null>(null)
  const [deleting, setDeleting] = useState<ManagedUser | null>(null)

  const query = search.trim().toLowerCase()
  const visible = data?.users.filter(
    (u) =>
      (role === 'all' || u.role === role) &&
      (u.name.toLowerCase().includes(query) || u.email.toLowerCase().includes(query)),
  )

  async function deleteUser(user: ManagedUser) {
    await api(`/users/${user.id}`, { method: 'DELETE' })
    toast.success(`Deleted ${user.name}`)
    reload()
  }

  return (
    <>
      <PageHeader
        title="Users"
        description="Everyone who can sign in to Vanta Learn."
        actions={
          <Button onClick={() => setAdding(true)}>
            <Plus />
            Add user
          </Button>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative sm:max-w-xs sm:flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or email"
            aria-label="Search users"
            className="pl-8"
          />
        </div>
        <Select
          value={role}
          onValueChange={(v) => v && setRole(v)}
          items={roleFilters}
        >
          <SelectTrigger className="sm:w-36" aria-label="Filter by role">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {roleFilters.map((r) => (
              <SelectItem key={r.value} value={r.value}>
                {r.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-sm text-muted-foreground sm:ml-auto">
          {visible ? `${visible.length} ${visible.length === 1 ? 'user' : 'users'}` : ' '}
        </p>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}
      {!data && !error && <Skeleton className="h-64 w-full rounded-xl" />}

      {visible?.length === 0 && (
        <EmptyState
          icon={UserX}
          title="No users found"
          text="Try a different search or role."
        />
      )}
      {visible && visible.length > 0 && (
        <UsersTable users={visible} onEdit={setEditing} onDelete={setDeleting} />
      )}

      <UserFormDialog open={adding} onOpenChange={setAdding} onSaved={reload} />
      {editing && (
        <UserFormDialog
          open
          onOpenChange={() => setEditing(null)}
          user={editing}
          onSaved={reload}
        />
      )}
      {deleting && (
        <ConfirmDialog
          open
          onOpenChange={() => setDeleting(null)}
          title={`Delete ${deleting.name}?`}
          description={`${deleting.email} will no longer be able to sign in. This cannot be undone.`}
          confirmLabel="Delete user"
          destructive
          onConfirm={() => deleteUser(deleting)}
        />
      )}
    </>
  )
}
