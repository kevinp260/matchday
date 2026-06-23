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
  // Replaces the default text+chevron box trigger entirely (e.g. a title
  // that's already shown elsewhere, with just a small chevron beside it)
  // -- same drawer/option behavior either way. triggerClassName replaces
  // "select-trigger" on the button so it can match its surroundings.
  customTrigger?: ReactNode
  triggerClassName?: string
}

export default function Select<T extends string>({
  value,
  onChange,
  options,
  label,
  id,
  searchThreshold = 8,
  customTrigger,
  triggerClassName,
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
      <button
        id={id}
        type="button"
        className={triggerClassName ?? 'select-trigger'}
        onClick={() => setOpen(true)}
      >
        {customTrigger ?? (
          <>
            <span>{selected?.label ?? 'Select…'}</span>
            <ChevronDownIcon className="select-trigger-chevron" />
          </>
        )}
      </button>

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
