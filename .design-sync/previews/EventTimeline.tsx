import { EventTimeline } from 'frontend'

// A match with a separate meet time before kickoff (TeamSchedule.tsx /
// EventDetail.tsx pattern).
export function MatchWithMeetTime() {
  return (
    <EventTimeline
      meetTime="2025-09-13T13:00:00"
      startTime="2025-09-13T14:00:00"
      startLabel="Kickoff"
      location="Riverside Park, Pitch 2"
    />
  )
}

// Training sessions have no separate meet time and use "Start" instead of
// "Kickoff".
export function TrainingNoMeet() {
  return <EventTimeline startTime="2025-09-16T18:30:00" startLabel="Start" location="Clubhouse training ground" />
}
