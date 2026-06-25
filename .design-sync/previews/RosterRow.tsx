import { useEffect, useRef } from 'react'
import { RosterRow } from 'frontend'

const ALL_POSITIONS = [
  { id: 'gk', code: 'GK', name: 'Goalkeeper', group: 'goalkeeper' as const, sort_order: 1 },
  { id: 'cb', code: 'CB', name: 'Centre-back', group: 'defender' as const, sort_order: 2 },
  { id: 'cm', code: 'CM', name: 'Central midfielder', group: 'midfielder' as const, sort_order: 3 },
  { id: 'st', code: 'ST', name: 'Striker', group: 'forward' as const, sort_order: 4 },
]

function membership(overrides: Record<string, unknown> = {}) {
  return {
    id: 'm1',
    user: { id: 'u1', email: 'sam@example.com', name: 'Sam Carter', preferred_foot: 'right' as const },
    team: 't1',
    role: 'player' as const,
    jersey_number: 9,
    is_captain: true,
    availability: 'available' as const,
    availability_note: '',
    available_from: null,
    positions: [{ code: 'ST', name: 'Striker', group: 'forward' as const, order: 0 }],
    joined_at: '2024-08-01T00:00:00Z',
    ...overrides,
  }
}

// Auto-expands the row on mount by clicking the real header button — the
// same interaction a user performs, just driven once before the screenshot.
function AutoExpand({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('.roster-row-header')?.click()
  }, [])
  return <div ref={ref}>{children}</div>
}

// Collapsed, editable by a coach/admin — the everyday squad-list look.
export function Collapsed() {
  return (
    <RosterRow
      membership={membership()}
      teamId="t1"
      canEdit
      isCoachOrAdmin
      isAdmin
      allPositions={ALL_POSITIONS}
    />
  )
}

// Expanded edit panel: position picker, captain toggle, availability +
// "available from" date, role (admin-only), and a note.
export function Expanded() {
  return (
    <AutoExpand>
      <RosterRow
        membership={membership({
          jersey_number: 4,
          is_captain: false,
          availability: 'injured',
          availability_note: 'Hamstring strain — back in 2 weeks',
          available_from: '2025-10-04',
          positions: [{ code: 'CB', name: 'Centre-back', group: 'defender' as const, order: 0 }],
        })}
        teamId="t1"
        canEdit
        isCoachOrAdmin
        isAdmin
        allPositions={ALL_POSITIONS}
      />
    </AutoExpand>
  )
}

// A regular player viewing the squad list — the header button is disabled,
// nothing is editable.
export function ReadOnly() {
  return (
    <RosterRow
      membership={membership({
        user: { id: 'u2', email: 'alex@example.com', name: 'Alex Kim', preferred_foot: '' },
        is_captain: false,
        jersey_number: 23,
      })}
      teamId="t1"
      canEdit={false}
      isCoachOrAdmin={false}
      isAdmin={false}
      allPositions={ALL_POSITIONS}
    />
  )
}
