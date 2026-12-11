import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { initials } from '@/lib/format'
import { cn } from '@/lib/utils'

// Initials on a soft primary background. No photos in this app.
export default function UserAvatar({
  name,
  size = 'default',
  className,
}: {
  name: string
  size?: 'default' | 'sm' | 'lg'
  className?: string
}) {
  return (
    <Avatar size={size} className={className}>
      <AvatarFallback
        className={cn(
          'bg-primary/15 font-medium text-primary',
          size === 'lg' && 'text-sm',
        )}
      >
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  )
}
