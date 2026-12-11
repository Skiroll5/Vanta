// Courses have no uploaded image. Each gets a gradient picked from a fixed
// palette by hashing its id, so the same course always looks the same.
const gradients: [string, string][] = [
  ['#6366f1', '#8b5cf6'], // indigo -> violet
  ['#0ea5e9', '#6366f1'], // sky -> indigo
  ['#14b8a6', '#0ea5e9'], // teal -> sky
  ['#10b981', '#14b8a6'], // emerald -> teal
  ['#f59e0b', '#ef4444'], // amber -> red
  ['#ec4899', '#8b5cf6'], // pink -> violet
  ['#f43f5e', '#f97316'], // rose -> orange
  ['#3b82f6', '#06b6d4'], // blue -> cyan
]

export function coverGradient(id: string) {
  let hash = 0
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  const [from, to] = gradients[hash % gradients.length]
  return { from, to, css: `linear-gradient(135deg, ${from}, ${to})` }
}
