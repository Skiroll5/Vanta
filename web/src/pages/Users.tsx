import { useEffect, useState } from 'react'
import PageHeader from '@/components/PageHeader'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { api } from '@/lib/api'
import type { Role } from '@/lib/auth'

type UserRow = { id: string; email: string; role: Role; createdAt: string }

export default function Users() {
  const [rows, setRows] = useState<UserRow[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api<{ users: UserRow[] }>('/users')
      .then((data) => setRows(data.users))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load users'),
      )
  }, [])

  return (
    <>
      <PageHeader
        title="Users"
        description="Accounts that can sign in to Vanta."
      />

      {error && <p className="text-sm text-destructive">{error}</p>}
      {!rows && !error && (
        <p className="text-sm text-muted-foreground">Loading...</p>
      )}

      {rows && (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Created</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>{u.email}</TableCell>
                  <TableCell>
                    <Badge variant={u.role === 'admin' ? 'default' : 'secondary'}>
                      {u.role}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {new Date(u.createdAt).toLocaleDateString()}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  )
}