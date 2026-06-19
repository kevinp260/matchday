import { useState } from 'react'
import Drawer from './Drawer'
import Select from './Select'
import { ChevronLeftIcon, ChevronRightIcon } from './NavIcons'

type Mode = 'date' | 'datetime'

interface ParsedValue {
  y: number
  m: number // 1-12
  d: number
  h: number
  min: number
}

// Native date/datetime-local input values are timezone-less local
// wall-clock strings ('YYYY-MM-DD' or 'YYYY-MM-DDTHH:mm'). Parsing one via
// `new Date(value)` would interpret a bare date as UTC midnight and can
// silently shift the displayed day by one depending on the viewer's
// timezone -- so this only ever splits the string into components and
// builds/reads Date objects through the local-component constructor.
function parseValue(value: string): ParsedValue | null {
  if (!value) return null
  const [datePart, timePart] = value.split('T')
  const [y, m, d] = datePart.split('-').map(Number)
  if (timePart) {
    const [h, min] = timePart.split(':').map(Number)
    return { y, m, d, h, min }
  }
  return { y, m, d, h: 0, min: 0 }
}

function pad(n: number) {
  return String(n).padStart(2, '0')
}

function formatValue(p: ParsedValue, mode: Mode): string {
  const datePart = `${p.y}-${pad(p.m)}-${pad(p.d)}`
  return mode === 'datetime' ? `${datePart}T${pad(p.h)}:${pad(p.min)}` : datePart
}

function todayParts(): ParsedValue {
  const now = new Date()
  return { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate(), h: now.getHours(), min: 0 }
}

function daysInMonth(y: number, m: number) {
  return new Date(y, m, 0).getDate()
}

// Monday-start weekday index (0=Mon ... 6=Sun), matching the convention
// TeamSchedule.tsx already uses for "This week"/"Next week" grouping.
function mondayIndex(y: number, m: number, d: number) {
  const jsDay = new Date(y, m - 1, d).getDay() // 0=Sun..6=Sat
  return (jsDay + 6) % 7
}

function buildMonthGrid(y: number, m: number): (number | null)[] {
  const total = daysInMonth(y, m)
  const leading = mondayIndex(y, m, 1)
  const cells: (number | null)[] = Array(leading).fill(null)
  for (let day = 1; day <= total; day++) cells.push(day)
  while (cells.length % 7 !== 0) cells.push(null)
  return cells
}

function formatDisplay(p: ParsedValue, mode: Mode): string {
  const date = new Date(p.y, p.m - 1, p.d, p.h, p.min)
  const datePart = date.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
  if (mode !== 'datetime') return datePart
  const timePart = date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  return `${datePart}, ${timePart}`
}

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const HOUR_OPTIONS = Array.from({ length: 24 }, (_, h) => ({ value: String(h), label: pad(h) }))
const MINUTE_OPTIONS = Array.from({ length: 12 }, (_, i) => ({ value: String(i * 5), label: pad(i * 5) }))

interface CalendarDrawerProps {
  value: string
  mode: Mode
  onConfirm: (value: string) => void
  onClear: () => void
  onClose: () => void
}

// A fresh instance of this is mounted each time the drawer opens (see the
// `key` in DateInput below), so every useState initializer here re-reads
// `value` exactly once per opening -- no effect needed to "resync" a draft
// from a prop that only changes between mounts, never during one.
function CalendarDrawer({ value, mode, onConfirm, onClear, onClose }: CalendarDrawerProps) {
  const initial = parseValue(value) ?? todayParts()
  const [viewYear, setViewYear] = useState(initial.y)
  const [viewMonth, setViewMonth] = useState(initial.m)
  const [draftDay, setDraftDay] = useState<number | null>(parseValue(value)?.d ?? null)
  const [draftHour, setDraftHour] = useState(initial.h)
  const [draftMinute, setDraftMinute] = useState(Math.round(initial.min / 5) * 5)

  function changeMonth(delta: number) {
    let y = viewYear
    let m = viewMonth + delta
    if (m < 1) {
      m = 12
      y -= 1
    } else if (m > 12) {
      m = 1
      y += 1
    }
    setViewYear(y)
    setViewMonth(m)
  }

  function confirm() {
    if (draftDay == null) return
    onConfirm(formatValue({ y: viewYear, m: viewMonth, d: draftDay, h: draftHour, min: draftMinute }, mode))
  }

  const grid = buildMonthGrid(viewYear, viewMonth)
  const today = todayParts()
  const monthLabel = new Date(viewYear, viewMonth - 1, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  })

  return (
    <Drawer open onClose={onClose} title={mode === 'datetime' ? 'Pick date & time' : 'Pick a date'}>
      <div className="calendar-header">
        <button type="button" className="icon-btn" onClick={() => changeMonth(-1)} aria-label="Previous month">
          <ChevronLeftIcon />
        </button>
        <span className="t1">{monthLabel}</span>
        <button type="button" className="icon-btn" onClick={() => changeMonth(1)} aria-label="Next month">
          <ChevronRightIcon />
        </button>
      </div>

      <div className="calendar-weekdays">
        {WEEKDAY_LABELS.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>

      <div className="calendar-grid">
        {grid.map((day, i) => {
          if (day == null) return <span key={i} />
          const isToday = day === today.d && viewMonth === today.m && viewYear === today.y
          const isSelected = day === draftDay
          return (
            <button
              key={i}
              type="button"
              className={`calendar-day${isToday ? ' is-today' : ''}${isSelected ? ' is-selected' : ''}`}
              onClick={() => setDraftDay(day)}
            >
              {day}
            </button>
          )
        })}
      </div>

      {mode === 'datetime' && (
        <div className="inline-form" style={{ marginTop: 16 }}>
          <Select
            label="Hour"
            value={String(draftHour)}
            onChange={(v) => setDraftHour(Number(v))}
            options={HOUR_OPTIONS}
          />
          <Select
            label="Minute"
            value={String(draftMinute)}
            onChange={(v) => setDraftMinute(Number(v))}
            options={MINUTE_OPTIONS}
          />
        </div>
      )}

      <div className="inline-form" style={{ marginTop: 16 }}>
        <button className="btn btn-primary" type="button" onClick={confirm} disabled={draftDay == null}>
          Done
        </button>
        {value && (
          <button className="btn btn-ghost" type="button" onClick={onClear}>
            Clear
          </button>
        )}
      </div>
    </Drawer>
  )
}

interface DateInputProps {
  value: string
  onChange: (value: string) => void
  mode?: Mode
  id?: string
  placeholder?: string
}

export default function DateInput({ value, onChange, mode = 'date', id, placeholder }: DateInputProps) {
  const [open, setOpen] = useState(false)
  const [openKey, setOpenKey] = useState(0)
  const parsed = parseValue(value)

  return (
    <>
      <button
        id={id}
        type="button"
        className="select-trigger"
        onClick={() => {
          setOpenKey((k) => k + 1)
          setOpen(true)
        }}
      >
        <span>{parsed ? formatDisplay(parsed, mode) : (placeholder ?? 'Select…')}</span>
      </button>

      {open && (
        <CalendarDrawer
          key={openKey}
          value={value}
          mode={mode}
          onConfirm={(v) => {
            onChange(v)
            setOpen(false)
          }}
          onClear={() => {
            onChange('')
            setOpen(false)
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}
