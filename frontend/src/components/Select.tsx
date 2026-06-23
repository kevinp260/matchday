import { type ReactNode, useState } from 'react'
import Drawer from './Drawer'
import { ChevronDownIcon } from './NavIcons'

export interface SelectOption<T extends string> {
  value: T
  label: string
}

interface SelectProps<T extends string> {
  value: T
  onChange: (value: T) => void
  options: SelectOption<T>[]
  label?: string
  id?: string
  // Below this many options, a filter box would just be one more thing to
  // read for no benefit -- it only renders once there's an actual list to
  // search through.
  searchThreshold?: number
  // When set, the trigger renders as a small icon button (e.g. next to a
  // title that already shows the current value) instead of the default
  // text+chevron box -- same drawer/option behavior either way.
  icon?: ReactNode
  iconLabel?: string
}

export default function Select<T extends string>({
  value,
  onChange,
  options,
  label,
  id,
  searchThreshold = 8,
  icon,
  iconLabel,
}: SelectProps<T>) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')

  const selected = options.find((o) => o.value === value)
  const showSearch = options.length > searchThreshold
  const filtered = showSearch
    ? options.filter((o) => o.label.toLowerCase().includes(query.toLowerCase()))
    : options

  function handleSelect(v: T) {
    onChange(v)
    setOpen(false)
    setQuery('')
  }

  return (
    <>
      {icon ? (
        <button
          id={id}
          type="button"
          className="icon-btn"
          onClick={() => setOpen(true)}
          aria-label={iconLabel}
        >
          {icon}
        </button>
      ) : (
        <button id={id} type="button" className="select-trigger" onClick={() => setOpen(true)}>
          <span>{selected?.label ?? 'Select…'}</span>
          <ChevronDownIcon className="select-trigger-chevron" />
        </button>
      )}

      <Drawer
        open={open}
        onClose={() => {
          setOpen(false)
          setQuery('')
        }}
        title={label ?? 'Choose'}
      >
        {showSearch && (
          <input
            type="text"
            placeholder="Search…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{ marginBottom: 12 }}
            autoFocus
          />
        )}
        <div className="divided-list">
          {filtered.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={`divided-list-item select-option${opt.value === value ? ' sel' : ''}`}
              onClick={() => handleSelect(opt.value)}
            >
              {opt.label}
            </button>
          ))}
          {filtered.length === 0 && (
            <p className="divided-list-item" style={{ margin: 0 }}>
              No matches.
            </p>
          )}
        </div>
      </Drawer>
    </>
  )
}
