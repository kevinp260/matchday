import { useEffect, useRef } from 'react'
import { Select, ChevronDownIcon } from 'frontend'

const AVAILABILITY = [
  { value: 'available', label: 'Available' },
  { value: 'injured', label: 'Injured' },
  { value: 'unavailable', label: 'Unavailable' },
]

// Auto-opens the drawer on mount by clicking the real trigger button — the
// same interaction a user performs, just driven once before the screenshot.
function AutoOpen({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('.select-trigger, [class*="team-switch-trigger"]')?.click()
  }, [])
  return <div ref={ref}>{children}</div>
}

// The everyday closed-trigger look (Settings.tsx's Availability field).
export function Default() {
  return <Select id="availability" label="Availability" value="available" onChange={() => {}} options={AVAILABILITY} />
}

// A fully custom trigger replacing the default text+chevron box — the
// header team-switcher (TeamLayout.tsx) swaps in the current team name with
// its own ChevronDownIcon, in place of a page title's plain subtitle text.
export function CustomTrigger() {
  return (
    <div className="page-header-title">
      <div>
        <h1>Home</h1>
        <Select
          label="Switch team"
          value="t1"
          onChange={() => {}}
          options={[
            { value: 't1', label: 'Riverside FC' },
            { value: 't2', label: 'Oakwood United' },
          ]}
          triggerClassName="page-header-subtitle team-switch-trigger"
          customTrigger={
            <>
              <span>Riverside FC</span>
              <ChevronDownIcon />
            </>
          }
        />
      </div>
    </div>
  )
}

// Opened: the picker drawer with the option list (the "Choose" sheet).
export function Open() {
  return (
    <AutoOpen>
      <Select id="availability-open" label="Availability" value="injured" onChange={() => {}} options={AVAILABILITY} />
    </AutoOpen>
  )
}

// Past the searchThreshold (8 options), the drawer grows a search box —
// easy to miss unless seen open with a long list, like a position picker.
export function SearchableOpen() {
  const positions = [
    'Goalkeeper', 'Centre-back', 'Left-back', 'Right-back', 'Defensive midfielder',
    'Central midfielder', 'Attacking midfielder', 'Left winger', 'Right winger', 'Striker',
  ].map((label) => ({ value: label, label }))
  return (
    <AutoOpen>
      <Select id="position-open" label="Position" value="Striker" onChange={() => {}} options={positions} />
    </AutoOpen>
  )
}
