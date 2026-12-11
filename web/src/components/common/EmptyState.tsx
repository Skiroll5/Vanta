import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

export default function EmptyState({
  icon: Icon,
  title,
  text,
  action,
}: {
  icon: LucideIcon
  title: string
  text?: string
  action?: ReactNode // usually a Button
}) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed px-6 py-12 text-center">
      <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-accent text-accent-foreground">
        <Icon className="size-6" />
      </div>
      <h3 className="font-medium">{title}</h3>
      {text && (
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">{text}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
