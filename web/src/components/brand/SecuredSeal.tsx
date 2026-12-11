import { LogoMark } from '@/components/brand/Logo'
import { cn } from '@/lib/utils'

// Small pill shown on the player, the lecture page and the login page. It never shrinks or wraps: next
// to a sentence on a narrow screen, the sentence wraps instead.
export default function SecuredSeal({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full whitespace-nowrap border border-protected/30 bg-protected-soft py-1 pr-2.5 pl-1.5 text-xs font-medium text-protected-foreground',
        className,
      )}
    >
      <LogoMark size={14} className="text-protected" />
      Secured by Vanta
    </span>
  )
}
