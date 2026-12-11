import PageHeader from '@/components/common/PageHeader'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type { Role } from '@/lib/auth'
import { useApi } from '@/lib/useApi'

type UserRow = { id: string; email: string; role: Role; createdAt: string }

export default function Users() {
  const { data, error } = useApi<{ users: UserRow[] }>('/users')
  const rows = data?.users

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