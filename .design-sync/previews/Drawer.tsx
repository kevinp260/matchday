import { useEffect, useState } from 'react'
import { Drawer } from 'frontend'

// Drawer is the bottom-sheet/modal shell Select and DateInput project their
// own content into — composing it here with the same divided-list pattern
// Select uses internally is the only render that's true to how it's used.
export function Default() {
  const [open, setOpen] = useState(false)
  useEffect(() => setOpen(true), [])
  return (
    <Drawer open={open} onClose={() => setOpen(false)} title="Availability">
      <div className="divided-list">
        {['Available', 'Injured', 'Unavailable'].map((label, i) => (
          <button
            key={label}
            type="button"
            className={`divided-list-item select-option${i === 0 ? ' sel' : ''}`}
          >
            {label}
          </button>
        ))}
      </div>
    </Drawer>
  )
}
