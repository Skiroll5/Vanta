import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { useLocation } from 'react-router'

// Breadcrumbs come from the URL, but ids in it ("/courses/ab12...") are not
// readable. A page that knows the real name registers it with
// useBreadcrumbLabel, e.g. useBreadcrumbLabel(course?.title).
type Labels = Record<string, string>

const BreadcrumbContext = createContext<{
  labels: Labels
  setLabel: (path: string, label: string | undefined) => void
} | null>(null)

export function BreadcrumbProvider({ children }: { children: ReactNode }) {
  const [labels, setLabels] = useState<Labels>({})

  function setLabel(path: string, label: string | undefined) {
    setLabels((current) => {
      if (current[path] === label) return current
      const next = { ...current }
      if (label === undefined) delete next[path]
      else next[path] = label
      return next
    })
  }

  return (
    <BreadcrumbContext value={{ labels, setLabel }}>
      {children}
    </BreadcrumbContext>
  )
}

export function useBreadcrumbs() {
  const ctx = useContext(BreadcrumbContext)
  if (!ctx) throw new Error('useBreadcrumbs must be used inside <BreadcrumbProvider>')
  return ctx
}

// Names `path` (default: the current URL) in the breadcrumb for as long as the
// calling page is mounted. Pass undefined while the name is still loading.
// The lecture page names two paths: its own and its course's.
export function useBreadcrumbLabel(label: string | undefined, path?: string) {
  const { setLabel } = useBreadcrumbs()
  const { pathname } = useLocation()
  const target = path ?? pathname

  useEffect(() => {
    setLabel(target, label)
    return () => setLabel(target, undefined)
    // setLabel is recreated every render; only the label and path matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, label])
}
