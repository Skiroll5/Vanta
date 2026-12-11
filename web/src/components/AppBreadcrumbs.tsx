import { Fragment } from 'react'
import { Link, useLocation } from 'react-router'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Skeleton } from '@/components/ui/skeleton'
import { useBreadcrumbs } from '@/lib/breadcrumbs'

// Fixed names for the static parts of the URL. Anything else is an id and
// takes its name from the breadcrumb context.
const staticLabels: Record<string, string> = {
  courses: 'Courses',
  investigations: 'Investigations',
  users: 'Users',
  profile: 'Profile',
}

export default function AppBreadcrumbs() {
  const { pathname } = useLocation()
  const { labels } = useBreadcrumbs()

  // Build the URL up to each segment. "lectures" has no page of its own, so
  // it is part of the URL but not a crumb.
  const parts = pathname.split('/').filter(Boolean)
  const crumbs = parts
    .map((segment, i) => {
      const to = `/${parts.slice(0, i + 1).join('/')}`
      return { to, segment, label: staticLabels[segment] ?? labels[to] }
    })
    .filter((crumb) => crumb.segment !== 'lectures')

  if (crumbs.length === 0) {
    return (
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbPage>Dashboard</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    )
  }

  return (
    <Breadcrumb className="min-w-0">
      <BreadcrumbList className="flex-nowrap">
        {crumbs.map((crumb, i) => {
          const last = i === crumbs.length - 1
          const label = crumb.label ?? <Skeleton className="h-4 w-24" />
          return (
            <Fragment key={crumb.to}>
              {i > 0 && <BreadcrumbSeparator />}
              <BreadcrumbItem className="min-w-0">
                {last ? (
                  <BreadcrumbPage className="truncate">{label}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink
                    render={<Link to={crumb.to} />}
                    className="truncate"
                  >
                    {label}
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
            </Fragment>
          )
        })}
      </BreadcrumbList>
    </Breadcrumb>
  )
}
