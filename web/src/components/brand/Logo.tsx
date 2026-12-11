import { useId } from 'react'
import { cn } from '@/lib/utils'

// The mark: a shield cut by a "V" made of two strokes. The right stroke is only
// half cut out, a nod to the two watermark variants (A and B) of every lecture.
export function LogoMark({
  size = 24,
  className,
}: {
  size?: number
  className?: string
}) {
  // Each mark needs its own mask id, or several on one page would share one.
  const maskId = useId()

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={cn('shrink-0 text-primary', className)}
    >
      <mask id={maskId}>
        <rect width="32" height="32" fill="#fff" />
        <path
          d="M10.5 11.5 16 21.5"
          stroke="#000"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path
          d="M21.5 11.5 16 21.5"
          stroke="#000"
          strokeWidth="3.2"
          strokeLinecap="round"
          opacity=".55"
        />
      </mask>
      <path
        mask={`url(#${maskId})`}
        fill="currentColor"
        d="M16 2 28 6.5V15c0 7.5-5.5 12.5-12 15C9.5 27.5 4 22.5 4 15V6.5L16 2Z"
      />
    </svg>
  )
}

// Mark plus the "vanta" wordmark with a small "learn" label.
export default function Logo({
  size = 28,
  showWordmark = true,
  className,
}: {
  size?: number
  showWordmark?: boolean
  className?: string
}) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <LogoMark size={size} />
      {showWordmark && (
        <span className="flex items-baseline gap-1 leading-none">
          <span
            className="font-semibold tracking-tight"
            style={{ fontSize: size * 0.72 }}
          >
            vanta
          </span>
          <span
            className="font-medium text-muted-foreground"
            style={{ fontSize: size * 0.4 }}
          >
            learn
          </span>
        </span>
      )}
    </span>
  )
}
