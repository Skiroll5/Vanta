import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { ManagedUser } from '@/lib/types'
import { useApi } from '@/lib/useApi'

// Admins pick which teacher owns a course. Only they may list users.
export default function TeacherSelect({
  value,
  onChange,
}: {
  value: string
  onChange: (teacherId: string) => void
}) {
  const { data } = useApi<{ users: ManagedUser[] }>('/users')
  const teachers = (data?.users ?? [])
    .filter((u) => u.role === 'teacher')
    .map((u) => ({ value: u.id, label: `${u.name} (${u.email})` }))

  return (
    <div className="flex flex-col gap-1.5">
      <Label>Teacher</Label>
      <Select
        value={teachers.length > 0 && value ? value : null} // null until the names are loaded
        onValueChange={(v) => onChange(v ?? '')}
        items={teachers}
      >
        <SelectTrigger className="w-full" aria-label="Teacher">
          <SelectValue placeholder={data ? 'Choose a teacher' : 'Loading teachers...'} />
        </SelectTrigger>
        <SelectContent>
          {teachers.map((t) => (
            <SelectItem key={t.value} value={t.value}>
              {t.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
