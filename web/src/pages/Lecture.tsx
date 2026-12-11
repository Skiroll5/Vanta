import { ArrowLeft, ChevronLeft, ChevronRight, Eye, VideoOff } from 'lucide-react'
import { Link, useParams } from 'react-router'
import SecuredSeal from '@/components/brand/SecuredSeal'
import EmptyState from '@/components/common/EmptyState'
import LecturePlaylist from '@/components/course/LecturePlaylist'
import LectureViewers from '@/components/course/LectureViewers'
import VideoPlayer from '@/components/player/VideoPlayer'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/lib/auth'
import { useBreadcrumbLabel } from '@/lib/breadcrumbs'
import { canManageCourse } from '@/lib/courses'
import { formatDate, formatDuration } from '@/lib/format'
import type { Lecture as LectureType } from '@/lib/types'
import { useApi } from '@/lib/useApi'

// Keyed so that switching lecture starts a fresh player and fresh data.
export default function Lecture() {
  const { id, videoId } = useParams()
  return <Watch key={videoId} courseId={id ?? ''} videoId={videoId ?? ''} />
}

function Watch({ courseId, videoId }: { courseId: string; videoId: string }) {
  const { user } = useAuth()
  const { data, error } = useApi<{
    video: LectureType
    course: { id: string; title: string; teacherId: string }
  }>(
    `/videos/${videoId}`,
  )
  const { data: list } = useApi<{ videos: LectureType[] }>(`/courses/${courseId}/videos`)
  const lecture = data?.video
  const course = data?.course

  useBreadcrumbLabel(lecture?.title)
  useBreadcrumbLabel(course?.title, `/courses/${courseId}`)

  const back = (
    <Button variant="outline" render={<Link to={`/courses/${courseId}`} />} nativeButton={false}>
      <ArrowLeft />
      Back to the course
    </Button>
  )

  if (error) {
    return (
      <EmptyState
        icon={VideoOff}
        title="Lecture not found"
        text="It may have been deleted, or you do not have access to it."
        action={back}
      />
    )
  }

  if (!lecture || !course) return <WatchSkeleton />

  if (lecture.status !== 'ready') {
    return (
      <EmptyState
        icon={VideoOff}
        title="This lecture is not ready yet"
        text="It is still being watermarked. Try again in a few minutes."
        action={back}
      />
    )
  }

  const playable = list?.videos.filter((l) => l.status === 'ready') ?? []
  const index = playable.findIndex((l) => l.id === lecture.id)
  const previous = playable[index - 1]
  const next = playable[index + 1]
  const lectureUrl = (l: LectureType) => `/courses/${courseId}/lectures/${l.id}`
  const viewers = lecture.viewers ?? 0

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="flex min-w-0 flex-col gap-4">
        <VideoPlayer videoId={lecture.id} />

        <div className="flex flex-col gap-2">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{lecture.title}</h1>
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
            <Link to={`/courses/${courseId}`} className="font-medium text-foreground hover:underline">
              {course.title}
            </Link>
            {lecture.duration != null && <span>· {formatDuration(lecture.duration)}</span>}
            <span>· {formatDate(lecture.createdAt)}</span>
            <span className="flex items-center gap-1">
              · <Eye className="size-3.5" /> {viewers} {viewers === 1 ? 'viewer' : 'viewers'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <SecuredSeal />
            This stream is invisibly watermarked to your account.
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              disabled={!previous}
              render={previous ? <Link to={lectureUrl(previous)} /> : undefined}
              nativeButton={!previous}
            >
              <ChevronLeft />
              Previous
            </Button>
            <Button
              variant="outline"
              disabled={!next}
              render={next ? <Link to={lectureUrl(next)} /> : undefined}
              nativeButton={!next}
            >
              Next
              <ChevronRight />
            </Button>
          </div>
        </div>

        {lecture.description && (
          <section className="rounded-xl bg-muted/50 p-4">
            <h2 className="mb-1 text-sm font-semibold">About this lecture</h2>
            <p className="text-sm whitespace-pre-line text-muted-foreground">{lecture.description}</p>
          </section>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        {playable.length > 0 && (
          <LecturePlaylist courseId={courseId} lectures={playable} currentId={lecture.id} />
        )}
        {canManageCourse(user, course) && <LectureViewers videoId={lecture.id} />}
      </div>
    </div>
  )
}

function WatchSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex flex-col gap-4">
        <Skeleton className="aspect-video w-full rounded-xl" />
        <Skeleton className="h-7 w-2/3" />
        <Skeleton className="h-4 w-1/3" />
      </div>
      <Skeleton className="h-64 rounded-xl" />
    </div>
  )
}
