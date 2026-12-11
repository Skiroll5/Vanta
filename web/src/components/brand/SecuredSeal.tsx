import { LogoMark } from '@/components/brand/Logo'
import { cn } from '@/lib/utils'

// Small pill shown on the player and the login page.
export default function SecuredSeal({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border border-protected/30 bg-protected-soft py-1 pr-2.5 pl-1.5 text-xs font-medium text-protected-foreground',
        className,
      )}
    >
      <LogoMark size={14} className="text-protected" />
      Secured by Vanta
    </span>
  )
}
