import { SearchCheck, Share2, Fingerprint } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const steps = [
  { icon: Fingerprint, text: 'Every stream is invisibly watermarked to the account watching it.' },
  { icon: Share2, text: 'If a recording leaks, you upload it to an investigation.' },
  { icon: SearchCheck, text: 'Vanta reads the watermark and names the account.' },
]

export default function HowVantaWorks() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>How Vanta protects your lectures</CardTitle>
      </CardHeader>
      <CardContent>
        <ol className="grid gap-4 sm:grid-cols-3">
          {steps.map(({ icon: Icon, text }, i) => (
            <li key={text} className="flex gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-protected-soft text-protected-foreground">
                <Icon className="size-4" />
              </span>
              <p className="text-sm text-muted-foreground">
                <span className="font-medium text-foreground">{i + 1}. </span>
                {text}
              </p>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  )
}
