import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import {
  updateMembership,
  type Availability,
  type Membership,
  type Position,
  type Role,
} from '../api/teams'
import Select from './Select'
import DateInput from './DateInput'

const AVAILABILITY_SELECT_OPTIONS: { value: Availability; label: string }[] = [
  { value: 'available', label: 'Available' },
  { value: 'injured', label: 'Injured' },
  { value: 'unavailable', label: 'Unavailable' },
]

const ROLE_SELECT_OPTIONS: { value: Role; label: string }[] = [
  { value: 'player', label: 'Player' },
  { value: 'coach', label: 'Coach' },
  { value: 'admin', label: 'Admin' },
]

const STATUS_CLASS: Record<Availability, string> = {
  available: 's-go',
  injured: 's-out',
  unavailable: 's-maybe',
}

const STATUS_LABEL: Record<Availability, string> = {
  available: 'Available',
  injured: 'Injured',
  unavailable: 'Unavailable',
}

interface RosterRowProps {
  membership: Membership
  teamId: string
  canEdit: boolean
  isCoachOrAdmin: boolean
  isAdmin: boolean
  allPositions: Position[]
}

export default function RosterRow({
  membership,
  teamId,
  canEdit,
  isCoachOrAdmin,
  isAdmin,
  allPositions,
}: RosterRowProps) {
  const queryClient = useQueryClient()
  const [expanded, setExpanded] = useState(false)

  const [jerseyNumber, setJerseyNumber] = useState(membership.jersey_number?.toString() ?? '')
  const [codes, setCodes] = useState<string[]>(membership.positions.map((p) => p.code))
  const [availability, setAvailability] = useState<Availability>(membership.availability)
  const [note, setNote] = useState(membership.availability_note)
  const [availableFrom, setAvailableFrom] = useState(membership.available_from ?? '')
  const [isCaptain, setIsCaptain] = useState(membership.is_captain)
  const [role, setRole] = useState<Role>(membership.role)

  const mutation = useMutation({
    mutationFn: () =>
      updateMembership(membership.id, {
        jersey_number: jerseyNumber ? Number(jerseyNumber) : null,
        position_codes: codes,
        availability,
        availability_note: note,
        available_from: availableFrom || null,
        ...(isCoachOrAdmin ? { is_captain: isCaptain } : {}),
        ...(isAdmin ? { role } : {}),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['members', teamId] })
      setExpanded(false)
    },
  })

  function toggleCode(code: string) {
    setCodes((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]))
  }

  const primary = membership.positions[0]
  const initials = (membership.user.name || membership.user.email).slice(0, 2).toUpperCase()

  return (
    <div className="card">
      <button
        type="button"
        className="roster-row-header"
        disabled={!canEdit}
        onClick={() => canEdit && setExpanded((e) => !e)}
      >
        <div className="avatar">{initials}</div>
        <div className="grow">
          <div className="t1">
            {membership.user.name || membership.user.email}
            {membership.is_captain && (
              <span className="cap" style={{ marginLeft: 6 }}>
                C
              </span>
            )}
          </div>
          <div className="t2">{primary ? primary.name : 'No position set'}</div>
        </div>
        {membership.jersey_number != null && (
          <span className="num" style={{ color: 'var(--ink-3)' }}>
            #{membership.jersey_number}
          </span>
        )}
        <span className={`status ${STATUS_CLASS[membership.availability]}`}>
          {STATUS_LABEL[membership.availability]}
        </span>
      </button>

      {expanded && (
        <div className="edit-panel">
          <Link
            className="btn btn-ghost"
            to={`/teams/${teamId}/ratings/${membership.id}`}
            style={{ marginBottom: 16, display: 'inline-block' }}
          >
            View ratings
          </Link>

          <div className="field-row">
            <div className="field">
              <label className="label" htmlFor={`number-${membership.id}`}>
                Jersey number
              </label>
              <input
                id={`number-${membership.id}`}
                type="number"
                min={0}
                value={jerseyNumber}
                onChange={(e) => setJerseyNumber(e.target.value)}
              />
            </div>

            {isCoachOrAdmin && (
              <div className="field">
                <span className="label">Captain</span>
                <button
                  type="button"
                  className={`pill captain-toggle${isCaptain ? ' sel' : ''}`}
                  aria-pressed={isCaptain}
                  onClick={() => setIsCaptain((c) => !c)}
                >
                  <span className="cap">C</span>
                  Captain
                </button>
              </div>
            )}
          </div>

          <div className="field">
            <span className="label">Positions (first selected is primary)</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {allPositions.map((p) => {
                const idx = codes.indexOf(p.code)
                const selected = idx !== -1
                return (
                  <button
                    key={p.code}
                    type="button"
                    className={`pill${selected ? ' sel' : ''}`}
                    aria-pressed={selected}
                    onClick={() => toggleCode(p.code)}
                  >
                    {p.name}
                    {selected && idx === 0 && <span className="tag">MAIN</span>}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="field-row">
            <div className="field">
              <label className="label" htmlFor={`avail-${membership.id}`}>
                Availability
              </label>
              <Select
                id={`avail-${membership.id}`}
                label="Availability"
                value={availability}
                onChange={(v) => setAvailability(v as Availability)}
                options={AVAILABILITY_SELECT_OPTIONS}
              />
            </div>

            <div className="field">
              <label className="label" htmlFor={`from-${membership.id}`}>
                Available from (optional)
              </label>
              <DateInput
                id={`from-${membership.id}`}
                mode="date"
                value={availableFrom}
                onChange={setAvailableFrom}
              />
            </div>
          </div>

          <div className="field">
            <label className="label" htmlFor={`note-${membership.id}`}>
              Note (optional)
            </label>
            <input
              id={`note-${membership.id}`}
              type="text"
              placeholder="e.g. back in 2 weeks"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          {isAdmin && (
            <div className="field">
              <label className="label" htmlFor={`role-${membership.id}`}>
                Role
              </label>
              <Select
                id={`role-${membership.id}`}
                label="Role"
                value={role}
                onChange={(v) => setRole(v as Role)}
                options={ROLE_SELECT_OPTIONS}
              />
            </div>
          )}

          <div className="inline-form" style={{ marginTop: 16 }}>
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => mutation.mutate()}
              disabled={mutation.isPending}
            >
              {mutation.isPending ? 'Saving…' : 'Save'}
            </button>
            <button className="btn btn-ghost" type="button" onClick={() => setExpanded(false)}>
              Cancel
            </button>
          </div>
          {mutation.isError && <p className="error-text">Couldn't save changes.</p>}
        </div>
      )}
    </div>
  )
}
