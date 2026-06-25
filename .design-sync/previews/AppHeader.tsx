import { AppHeader } from 'frontend'

// The page-header bar used at the top of every top-level page (TeamsList.tsx).
export function Default() {
  return <AppHeader title="My Teams" />
}

// Longer page titles (e.g. a sub-page deep in Settings) still fit alongside
// the Log out action.
export function LongTitle() {
  return <AppHeader title="Manage rating attributes" />
}
