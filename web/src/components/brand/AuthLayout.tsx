import type { ReactNode } from 'react'
import { EyeOff, Fingerprint, Video } from 'lucide-react'
import Logo from '@/components/brand/Logo'
import SecuredSeal from '@/components/brand/SecuredSeal'

const points = [
  {
    icon: EyeOff,
    title: 'An invisible watermark per account',
    text: 'Every stream carries a code that belongs to the person watching.',
  },
  {
    icon: Fingerprint,
    title: 'Leaks traced to the account',
    text: 'A leaked copy points back to who streamed it.',
  },
  {
    icon: Video,
    title: 'Survives screen recording',
    text: 'The mark stays in the picture, even when it is filmed.',
  },
]

// Split screen shared by sign in and sign up: brand panel on the left (a
// slim header on mobile), the form on the right.
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-svh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative overflow-hidden bg-gradient-to-br from-indigo-700 via-indigo-800 to-slate-950 p-6 text-white lg:flex lg:flex-col lg:justify-between lg:p-12">
        {/* soft glow + dot pattern */}
        <div className="pointer-events-none absolute -top-24 -right-24 size-96 rounded-full bg-violet-500/30 blur-3xl" />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.12]"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, white 1px, transparent 0)',
            backgroundSize: '24px 24px',
          }}
        />

        <Logo className="relative text-white [&_svg]:text-white [&_span]:text-white" />

        <div className="relative hidden lg:block">
          <h2 className="max-w-md text-4xl leading-tight font-semibold tracking-tight">
            Lectures your students can watch, and nobody can steal.
          </h2>
          <ul className="mt-10 flex max-w-md flex-col gap-6">
            {points.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/20">
                  <Icon className="size-5" />
                </span>
                <span>
                  <span className="block font-medium">{title}</span>
                  <span className="block text-sm text-indigo-100/80">
                    {text}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative hidden text-sm text-indigo-100/70 lg:block">
          Vanta Learn, a proof of concept.
        </p>
      </aside>

      <main className="flex flex-col items-center justify-center gap-6 p-6 sm:p-12">
        <div className="w-full max-w-sm">{children}</div>
        <SecuredSeal />
      </main>
    </div>
  )
}
