import { coverGradient } from '@/lib/cover'
import { initials } from '@/lib/format'
import { cn } from '@/lib/utils'

const sizes = {
  card: 'aspect-[16/9] w-full text-3xl',
  hero: 'h-40 w-full text-5xl sm:h-48',
  sm: 'size-12 rounded-lg text-base',
}

// Generated cover: the course gradient, a faint dot pattern and the title's initials.
export default function CourseCover({
  id,
  title,
  size = 'card',
  className,
}: {
  id: string
  title: string
  size?: keyof typeof sizes
  className?: string
}) {
  return (
    <div
      className={cn(
        'relative flex items-center justify-center overflow-hidden font-semibold tracking-tight text-white select-none',
        sizes[size],
        className,
      )}
      style={{ backgroundImage: coverGradient(id).css }}
      aria-hidden="true"
    >
      <div
        className="absolute inset-0 opacity-25"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, white 1px, transparent 0)',
          backgroundSize: '18px 18px',
        }}
      />
      <div className="absolute -right-6 -bottom-10 size-32 rounded-full bg-white/15 blur-sm" />
      <span className="relative drop-shadow-sm">{initials(title)}</span>
    </div>
  )
}
