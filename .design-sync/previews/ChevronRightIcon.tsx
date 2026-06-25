import { ChevronRightIcon } from 'frontend'

// Plain use — color comes from the ancestor's text color (the icons use
// stroke="currentColor"), matching how they're used standalone in the app
// (e.g. inside Select's trigger, or a header icon button).
export function Default() {
  return (
    <div style={{ display: 'inline-flex', color: 'var(--ink)', padding: 12 }}>
      <ChevronRightIcon />
    </div>
  )
}

// The bottom-nav active-tab treatment (TeamLayout.tsx): a pitch-tinted pill
// behind the icon, in the pitch accent color, the same tokens `.nav a.on
// svg` applies.
export function ActiveNavTab() {
  return (
    <div
      style={{
        display: 'inline-flex',
        color: 'var(--pitch)',
        background: 'var(--pitch-tint)',
        borderRadius: 'var(--r-pill)',
        padding: '6px 16px',
      }}
    >
      <ChevronRightIcon />
    </div>
  )
}
