import { useEffect, useRef } from 'react'
import { DateInput } from 'frontend'

// Auto-opens the calendar drawer on mount by clicking the real trigger
// button — the same interaction a user performs, just driven once before
// the screenshot.
function AutoOpen({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('.select-trigger')?.click()
  }, [])
  return <div ref={ref}>{children}</div>
}

// Closed trigger, date-only mode (Settings.tsx "Available from").
export function DateMode() {
  return <DateInput id="available-from" mode="date" value="2025-09-20" onChange={() => {}} />
}

// Closed trigger, datetime mode (TeamSchedule.tsx "Meet time").
export function DateTimeMode() {
  return <DateInput id="meet-time" mode="datetime" value="2025-09-13T13:00" onChange={() => {}} placeholder="Optional" />
}

// Opened: the calendar grid (date mode).
export function CalendarOpen() {
  return (
    <AutoOpen>
      <DateInput id="available-from-open" mode="date" value="2025-09-20" onChange={() => {}} />
    </AutoOpen>
  )
}

// Opened in datetime mode: the calendar grid plus the hour/minute pickers.
export function CalendarOpenDateTime() {
  return (
    <AutoOpen>
      <DateInput id="meet-time-open" mode="datetime" value="2025-09-13T13:00" onChange={() => {}} />
    </AutoOpen>
  )
}
