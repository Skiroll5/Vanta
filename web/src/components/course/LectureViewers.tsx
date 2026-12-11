import { Eye } from 'lucide-react'
import UserAvatar from '@/components/common/UserAvatar'
import { Skeleton } from '@/components/ui/skeleton'
import { formatRelative } from '@/lib/format'
import { useApi } from '@/lib/useApi'

type Viewer = { id: string; name: string; email: string; firstSeen: string }

// The students who have watched a lecture, newest first. Shown in the watch page's side column,
// only to the course's teacher and admins.
export default function LectureViewers({ videoId }: { videoId: string }) {
  const { data, error } = useApi<{ viewers: Viewer[] }>(`/videos/${videoId}/viewers`)
  const viewers = data?.viewers

  return (
    <section className="flex flex-col rounded-xl border bg-card">
      <h2 className="flex items-center gap-2 border-b px-4 py-3 font-semibold tracking-tight">
        <Eye className="size-4 text-muted-foreground" />
        Viewers{viewers && ` (${viewers.length})`}
      </h2>
      {error && <p className="p-4 text-sm text-destructive">{error}</p>}
      {!viewers && !error && <Skeleton className="m-4 h-16" />}
      {viewers?.length === 0 && (
        <p className="p-4 text-sm text-muted-foreground">No student has watched this lecture yet.</p>
      )}
      {viewers && viewers.length > 0 && (
        <ul className="max-h-72 overflow-y-auto p-2">
          {viewers.map((v) => (
            <li key={v.id} className="flex items-center gap-3 rounded-lg p-2 text-sm">
              <UserAvatar name={v.name} size="sm" />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{v.name}</span>
                <span className="truncate text-xs text-muted-foreground">{v.email}</span>
              </div>
              <span
                className="shrink-0 text-xs text-muted-foreground"
                title={`First watched ${new Date(v.firstSeen).toLocaleString()}`}
              >
                {formatRelative(v.firstSeen)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
