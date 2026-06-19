function formatTime(value: string) {
  return new Date(value).toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

interface EventTimelineProps {
  meetTime?: string | null
  startTime: string
  startLabel: string
  location?: string | null
}

// Meet time (if any) listed above start time, matching the order they
// actually happen in -- with a colored dot per row so the two are easy
// to tell apart at a glance instead of one run-on "date · meet date" line.
export default function EventTimeline({ meetTime, startTime, startLabel, location }: EventTimelineProps) {
  return (
    <div className="event-timeline">
      {meetTime && (
        <div className="event-timeline-row">
          <span className="event-timeline-dot" />
          <span className="event-timeline-label">Meet</span>
          <span className="event-timeline-time">{formatTime(meetTime)}</span>
        </div>
      )}
      <div className="event-timeline-row is-start">
        <span className="event-timeline-dot" />
        <span className="event-timeline-label">{startLabel}</span>
        <span className="event-timeline-time">{formatTime(startTime)}</span>
      </div>
      {location && <div className="event-timeline-location">{location}</div>}
    </div>
  )
}
