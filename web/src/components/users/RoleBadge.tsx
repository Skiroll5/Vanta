import { Badge } from '@/components/ui/badge'
import type { Role } from '@/lib/types'
import { cn } from '@/lib/utils'

const styles: Record<Role, string> = {
  admin: 'bg-primary/15 text-primary',
  teacher: 'bg-protected-soft text-protected-foreground',
  student: 'bg-secondary text-secondary-foreground',
}

export default function RoleBadge({ role }: { role: Role }) {
  return (
    <Badge variant="secondary" className={cn('capitalize', styles[role])}>
      {role}
    </Badge>
  )
}
