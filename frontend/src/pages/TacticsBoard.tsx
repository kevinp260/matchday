import { useState } from 'react'
import { DndContext, useDraggable, useDroppable, type DragEndEvent } from '@dnd-kit/core'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { useMyMembership } from '../hooks/useMyMembership'
import { listAttendance, type MembershipSummary } from '../api/events'
import PageHeaderAction from '../components/PageHeaderAction'
import Drawer from '../components/Drawer'
import Select from '../components/Select'
import {
  addToBench,
  createOrResetLineup,
  getLineup,
  removeBenchSlot,
  updateSlot,
  type LineupFormat,
  type LineupSlot,
} from '../api/tactics'

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

// Typing "3312" should produce "3-3-1-2" -- each digit is its own row count
// (no real formation row runs into double digits), so the hyphens are
// derived from digit boundaries rather than typed directly.
function formatFormationInput(raw: string): string {
  return raw.replace(/[^0-9]/g, '').split('').join('-')
}

function initials(user: { name: string; email: string }) {
  return (user.name || user.email).slice(0, 2).toUpperCase()
}

function displayName(user: { name: string; email: string }) {
  return user.name || user.email
}

function findNearestEmptySlot(slots: LineupSlot[], x: number, y: number) {
  const empty = slots.filter((s) => s.role === 'starter' && !s.membership)
  if (empty.length === 0) return null
  return empty.reduce((closest, slot) => {
    const d = (slot.x - x) ** 2 + (slot.y - y) ** 2
    const dc = (closest.x - x) ** 2 + (closest.y - y) ** 2
    return d < dc ? slot : closest
  })
}

type DragData =
  | { type: 'pool'; membershipId: string }
  | { type: 'starter'; slotId: string; membershipId?: string }

const FORMAT_OPTIONS: LineupFormat[] = [5, 6, 7, 9, 11]
const FORMAT_SELECT_OPTIONS = FORMAT_OPTIONS.map((f) => ({ value: String(f), label: `${f}-a-side` }))

function PitchDroppable({ children }: { children: React.ReactNode }) {
  const { setNodeRef } = useDroppable({ id: 'pitch' })
  return (
    <div ref={setNodeRef} className="pitch">
      <svg className="pitch-lines" viewBox="0 0 100 100" preserveAspectRatio="none">
        <rect x="18" y="2" width="64" height="16" />
        <rect x="18" y="82" width="64" height="16" />
        <line x1="0" y1="50" x2="100" y2="50" />
        <circle cx="50" cy="50" r="14" />
        <circle className="pitch-spot" cx="50" cy="50" r="0.8" />
      </svg>
      {children}
    </div>
  )
}

function BenchDroppable({ children }: { children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: 'bench' })
  return (
    <div ref={setNodeRef} className={`card bench-drop-target${isOver ? ' over' : ''}`}>
      <h3>Bench</h3>
      {children}
    </div>
  )
}

function PoolChip({ membership }: { membership: MembershipSummary }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `pool-${membership.id}`,
    data: { type: 'pool', membershipId: membership.id } satisfies DragData,
  })
  return (
    <span
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className="pill pool-chip"
      style={{
        transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
        position: isDragging ? 'relative' : undefined,
        zIndex: isDragging ? 5 : undefined,
      }}
    >
      {displayName(membership.user)}
    </span>
  )
}

interface StarterTokenProps {
  slot: LineupSlot
  // While a move is in flight, the server hasn't confirmed it yet, but the
  // cache (and therefore slot.x/y) hasn't been touched either -- without
  // these overrides the token snaps back to its pre-drag spot for that gap
  // and only jumps to the real position once the refetch lands. If a
  // second drag starts inside that gap, dnd-kit measures its starting
  // point from that stale, about-to-move position, which is exactly what
  // reads as "one drag behind." Rendering the optimistic position/hidden
  // state immediately removes the gap these conditions need to occur in.
  pendingPosition?: { x: number; y: number }
  isLeaving?: boolean
}

function StarterToken({ slot, pendingPosition, isLeaving }: StarterTokenProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `slot-${slot.id}`,
    data: {
      type: 'starter',
      slotId: slot.id,
      membershipId: slot.membership?.id,
    } satisfies DragData,
    disabled: !slot.membership || isLeaving,
  })

  const outOfPosition =
    !!slot.membership &&
    !!slot.position &&
    !slot.membership.positions.some((p) => p.code === slot.position!.code)

  const label = slot.membership
    ? (slot.membership.jersey_number?.toString() ?? initials(slot.membership.user))
    : slot.position?.code ?? '+'

  // Centering is done with margin (see .pitch-token in index.css), not a
  // permanent transform -- dnd-kit's default draggable measurement
  // inverse-transforms away whatever transform is already on the element
  // before measuring it, so a static centering transform here would get
  // silently undone and throw off every drop calculation by exactly half
  // the token's size. Only the live drag delta belongs in this property.
  const x = pendingPosition?.x ?? slot.x
  const y = pendingPosition?.y ?? slot.y

  return (
    <div
      ref={setNodeRef}
      {...(slot.membership && !isLeaving ? listeners : {})}
      {...attributes}
      className={`pitch-token${!slot.membership ? ' empty' : ''}${outOfPosition ? ' out-of-position' : ''}`}
      style={{
        left: `${x * 100}%`,
        top: `${y * 100}%`,
        transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
        zIndex: isDragging ? 5 : undefined,
        opacity: isLeaving ? 0.4 : undefined,
      }}
      title={slot.membership ? displayName(slot.membership.user) : 'Empty slot'}
    >
      {label}
    </div>
  )
}

export default function TacticsBoard() {
  const { id, eventId } = useParams<{ id: string; eventId: string }>()
  const teamId = id as string
  const queryClient = useQueryClient()
  const { isCoachOrAdmin } = useMyMembership(teamId)

  const [format, setFormat] = useState<LineupFormat>(7)
  const [formation, setFormation] = useState('2-3-1')
  const [formatDrawerOpen, setFormatDrawerOpen] = useState(false)
  const [pendingReposition, setPendingReposition] = useState<{
    slotId: string
    x: number
    y: number
  } | null>(null)
  const [movingMembershipIds, setMovingMembershipIds] = useState<Set<string>>(new Set())

  function markMoving(membershipId: string | undefined) {
    if (!membershipId) return
    setMovingMembershipIds((prev) => new Set(prev).add(membershipId))
  }
  function clearMoving(membershipId: string | undefined) {
    if (!membershipId) return
    setMovingMembershipIds((prev) => {
      const next = new Set(prev)
      next.delete(membershipId)
      return next
    })
  }

  const lineupQuery = useQuery({
    queryKey: ['lineup', eventId],
    queryFn: () => getLineup(eventId as string),
    retry: false,
  })
  const attendanceQuery = useQuery({
    queryKey: ['attendance', eventId],
    queryFn: () => listAttendance(eventId as string),
  })

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ['lineup', eventId] })
  }

  const setupMutation = useMutation({
    mutationFn: () => createOrResetLineup(eventId as string, format, formation),
    onSuccess: () => {
      invalidate()
      setFormatDrawerOpen(false)
    },
  })
  const assignMutation = useMutation({
    mutationFn: ({ slotId, payload }: { slotId: string; payload: Parameters<typeof updateSlot>[1] }) =>
      updateSlot(slotId, payload),
    onSuccess: invalidate,
  })
  const benchMutation = useMutation({
    mutationFn: (membershipId: string) => addToBench(eventId as string, membershipId),
    onSuccess: invalidate,
  })
  const removeBenchMutation = useMutation({
    mutationFn: (slotId: string) => removeBenchSlot(slotId),
    onSuccess: invalidate,
  })
  const moveToBenchMutation = useMutation({
    mutationFn: async ({ slotId, membershipId }: { slotId: string; membershipId: string }) => {
      await updateSlot(slotId, { membership_id: null })
      return addToBench(eventId as string, membershipId)
    },
    onSuccess: invalidate,
  })

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    const lineup = lineupQuery.data
    if (!over || !lineup) return
    const data = active.data.current as DragData | undefined
    if (!data) return

    if (over.id === 'pitch') {
      const activeRect = active.rect.current.translated
      const pitchRect = over.rect
      if (!activeRect) return
      const x = clamp(
        (activeRect.left + activeRect.width / 2 - pitchRect.left) / pitchRect.width,
        0,
        1,
      )
      const y = clamp(
        (activeRect.top + activeRect.height / 2 - pitchRect.top) / pitchRect.height,
        0,
        1,
      )

      if (data.type === 'pool') {
        const target = findNearestEmptySlot(lineup.slots, x, y)
        if (!target) return
        // Snap to the target slot's own formation point rather than the
        // raw (imprecise) drop coordinates -- otherwise the marker you
        // were aiming for visually shifts to wherever you happened to
        // release, instead of landing exactly on the spot it showed.
        markMoving(data.membershipId)
        assignMutation.mutate(
          { slotId: target.id, payload: { membership_id: data.membershipId, x: target.x, y: target.y } },
          { onSettled: () => clearMoving(data.membershipId) },
        )
      } else {
        setPendingReposition({ slotId: data.slotId, x, y })
        assignMutation.mutate(
          { slotId: data.slotId, payload: { x, y } },
          { onSettled: () => setPendingReposition(null) },
        )
      }
    } else if (over.id === 'bench') {
      if (data.type === 'pool') {
        markMoving(data.membershipId)
        benchMutation.mutate(data.membershipId, { onSettled: () => clearMoving(data.membershipId) })
      } else if (data.membershipId) {
        markMoving(data.membershipId)
        moveToBenchMutation.mutate(
          { slotId: data.slotId, membershipId: data.membershipId },
          { onSettled: () => clearMoving(data.membershipId) },
        )
      }
    }
  }

  if (lineupQuery.isLoading || attendanceQuery.isLoading) {
    return <p>Loading…</p>
  }

  if (lineupQuery.isError) {
    if (!isCoachOrAdmin) {
      return <p>No lineup set yet.</p>
    }
    return (
      <div className="card">
        <h2>Set up the lineup</h2>
        <div className="field">
          <label className="label" htmlFor="lineup-format">
            Format
          </label>
          <Select
            id="lineup-format"
            label="Format"
            value={String(format)}
            onChange={(v) => setFormat(Number(v) as LineupFormat)}
            options={FORMAT_SELECT_OPTIONS}
          />
        </div>
        <div className="field">
          <label className="label" htmlFor="lineup-formation">
            Formation (optional)
          </label>
          <input
            id="lineup-formation"
            type="text"
            inputMode="numeric"
            value={formation}
            onChange={(e) => setFormation(formatFormationInput(e.target.value))}
            placeholder="e.g. 2-3-1"
          />
        </div>
        {setupMutation.isError && (
          <p className="error-text">
            Check the formation rows (1-5, front to back) plus the goalkeeper add up to the
            format.
          </p>
        )}
        <button
          className="btn btn-primary"
          type="button"
          onClick={() => setupMutation.mutate()}
          disabled={setupMutation.isPending}
        >
          {setupMutation.isPending ? 'Creating…' : 'Create lineup'}
        </button>
      </div>
    )
  }

  const lineup = lineupQuery.data!
  const starters = lineup.slots.filter((s) => s.role === 'starter')
  const benchSlots = lineup.slots.filter((s) => s.role === 'bench')
  const placedIds = new Set(lineup.slots.map((s) => s.membership?.id).filter(Boolean))
  const pool = (attendanceQuery.data ?? [])
    .filter(
      (a) =>
        a.status === 'attending' &&
        !placedIds.has(a.membership.id) &&
        !movingMembershipIds.has(a.membership.id),
    )
    .map((a) => a.membership)

  return (
    <div>
      {isCoachOrAdmin && (
        <PageHeaderAction>
          <button className="btn btn-ghost" type="button" onClick={() => setFormatDrawerOpen(true)}>
            Change format
          </button>
        </PageHeaderAction>
      )}

      {isCoachOrAdmin && (
        <Drawer
          open={formatDrawerOpen}
          onClose={() => setFormatDrawerOpen(false)}
          title="Change format / formation"
        >
          <p className="label" style={{ marginTop: -8, marginBottom: 16 }}>
            Resets the board — everyone gets unassigned and starts over.
          </p>
          <div className="field">
            <label className="label" htmlFor="tactics-format">
              Format
            </label>
            <Select
              id="tactics-format"
              label="Format"
              value={String(format)}
              onChange={(v) => setFormat(Number(v) as LineupFormat)}
              options={FORMAT_SELECT_OPTIONS}
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="tactics-formation">
              Formation
            </label>
            <input
              id="tactics-formation"
              type="text"
              inputMode="numeric"
              value={formation}
              onChange={(e) => setFormation(formatFormationInput(e.target.value))}
              placeholder="e.g. 2-3-1"
            />
          </div>
          {setupMutation.isError && (
            <p className="error-text">
              Check the formation rows (1-5, front to back) plus the goalkeeper add up to the
              format.
            </p>
          )}
          <button
            className="btn btn-primary"
            type="button"
            onClick={() => setupMutation.mutate()}
            disabled={setupMutation.isPending}
          >
            {setupMutation.isPending ? 'Resetting…' : 'Reset board'}
          </button>
        </Drawer>
      )}

      <DndContext onDragEnd={handleDragEnd}>
        <div className="tactics-layout">
          <PitchDroppable>
            {starters.map((slot) => (
              <StarterToken
                key={slot.id}
                slot={slot}
                pendingPosition={pendingReposition?.slotId === slot.id ? pendingReposition : undefined}
                isLeaving={!!slot.membership && movingMembershipIds.has(slot.membership.id)}
              />
            ))}
          </PitchDroppable>

          <div className="tactics-side">
            {isCoachOrAdmin && (
              <div className="card">
                <h3>Pool (attending, not yet placed)</h3>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                  {pool.map((m) => (
                    <PoolChip key={m.id} membership={m} />
                  ))}
                  {pool.length === 0 && <p style={{ margin: 0 }}>Everyone attending is placed.</p>}
                </div>
              </div>
            )}

            <BenchDroppable>
              <div className="list-stack" style={{ marginTop: 8 }}>
                {benchSlots.map((slot) => (
                  <div key={slot.id} className="row">
                    <div className="avatar">
                      {slot.membership ? initials(slot.membership.user) : '?'}
                    </div>
                    <div className="grow t1">
                      {slot.membership ? displayName(slot.membership.user) : 'Unknown'}
                    </div>
                    {isCoachOrAdmin && (
                      <button
                        className="btn btn-ghost"
                        type="button"
                        onClick={() => removeBenchMutation.mutate(slot.id)}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ))}
                {benchSlots.length === 0 && <p style={{ margin: 0 }}>No bench players yet.</p>}
              </div>
            </BenchDroppable>
          </div>
        </div>
      </DndContext>
    </div>
  )
}
