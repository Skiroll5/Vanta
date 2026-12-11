import { useCallback, useSyncExternalStore } from 'react'

// The theme lives as a "dark" class on <html> (set before first paint by index.html)
// and in localStorage. Reading the class keeps every component in sync.
function subscribe(callback: () => void) {
  const observer = new MutationObserver(callback)
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  })
  return () => observer.disconnect()
}

export function useTheme() {
  const dark = useSyncExternalStore(subscribe, () =>
    document.documentElement.classList.contains('dark'),
  )

  const setDark = useCallback((next: boolean) => {
    document.documentElement.classList.toggle('dark', next)
    localStorage.setItem('theme', next ? 'dark' : 'light')
  }, [])

  return { theme: dark ? ('dark' as const) : ('light' as const), setDark }
}
