import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import RosterRow from '../components/RosterRow'
import Drawer from '../components/Drawer'
import PageHeaderAction from '../components/PageHeaderAction'
import {
  getPositions,
  getTeam,
  regenerateJoinCode,
  type Membership,
  type PositionGroup,
} from '../api/teams'
import { useMyMembership } from '../hooks/useMyMembership'

const GROUP_ORDER: (PositionGroup | 'unassigned')[] = [
  'goalkeeper',
  'defender',
  'midfielder',
  'forward',
  'unassigned',
]

const GROUP_LABELS: Record<string, string> = {
  goalkeeper: 'Goalkeepers',
  defender: 'Defenders',
  midfielder: 'Midfielders',
  forward: 'Forwards',
  unassigned: 'Unassigned',
}

function inviteUrl(code: string) {
  return `${window.location.origin}/join/${code}`
}

function groupRoster(members: Membership[]) {
  const groups = new Map<string, Membership[]>()
  for (const member of members) {
    const key = member.positions[0]?.group ?? 'unassigned'
    groups.set(key, [...(groups.get(key) ?? []), member])
  }
  return GROUP_ORDER.filter((key) => groups.has(key)).map((key) => ({
    key,
    label: GROUP_LABELS[key],
    members: groups.get(key)!,
  }))
}

export default function TeamSquad() {
  const { id } = useParams<{ id: string }>()
  const teamId = id as string
  const queryClient = useQueryClient()
  const [copied, setCopied] = useState(false)
  const [inviteOpen, setInviteOpen] = useState(false)

  const { membersQuery, membership, isCoachOrAdmin } = useMyMembership(teamId)
  const isAdmin = membership?.role === 'admin'
  const positionsQuery = useQuery({ queryKey: ['positions'], queryFn: getPositions })
  const teamQuery = useQuery({
    queryKey: ['team', teamId],
    queryFn: () => getTeam(teamId),
    enabled: isCoachOrAdmin,
  })

  const regenerateMutation = useMutation({
    mutationFn: () => regenerateJoinCode(teamId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['team', teamId] }),
  })

  async function shareInviteLink(code: string) {
    const url = inviteUrl(code)
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: `Join ${teamQuery.data?.name ?? 'the team'}`, url })
      } catch {
        // User cancelled the share sheet -- not an error worth surfacing.
      }
      return
    }
    await navigator.clipboard.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const groups = membersQuery.data ? groupRoster(membersQuery.data) : []

  return (
    <>
      {isCoachOrAdmin && (
        <PageHeaderAction>
          <button className="btn btn-ghost" type="button" onClick={() => setInviteOpen(true)}>
            Invite
          </button>
        </PageHeaderAction>
      )}

      {groups.map((group) => (
        <div key={group.key}>
          <h3 className="section-heading">{group.label}</h3>
          <div className="card-grid">
            {group.members.map((m) => (
              <RosterRow
                key={m.id}
                membership={m}
                teamId={teamId}
                canEdit={isCoachOrAdmin}
                isCoachOrAdmin={isCoachOrAdmin}
                isAdmin={isAdmin}
                allPositions={positionsQuery.data ?? []}
              />
            ))}
          </div>
        </div>
      ))}

      {isCoachOrAdmin && (
        <Drawer open={inviteOpen} onClose={() => setInviteOpen(false)} title="Invite players">
          <p className="label" style={{ marginTop: -8, marginBottom: 16 }}>
            Share the link — anyone who opens it can register or log in and joins as a player.
            Promote them to coach or admin afterward from the roster.
          </p>

          {teamQuery.data && (
            <>
              <div
                className="card"
                style={{
                  textAlign: 'center',
                  padding: '24px 16px',
                  marginBottom: 16,
                }}
              >
                <span
                  className="num"
                  style={{ fontSize: 36, fontWeight: 700, letterSpacing: '0.08em' }}
                >
                  {teamQuery.data.join_code}
                </span>
              </div>

              <div className="inline-form">
                <button
                  className="btn btn-primary"
                  type="button"
                  onClick={() => shareInviteLink(teamQuery.data!.join_code)}
                >
                  {copied
                    ? 'Copied!'
                    : typeof navigator.share === 'function'
                      ? 'Share invite link'
                      : 'Copy invite link'}
                </button>
                <button
                  className="btn btn-ghost"
                  type="button"
                  onClick={() => regenerateMutation.mutate()}
                  disabled={regenerateMutation.isPending}
                >
                  {regenerateMutation.isPending ? 'Regenerating…' : 'Regenerate'}
                </button>
              </div>
              <p className="label" style={{ marginTop: 8 }}>
                Regenerating replaces the code and link — the old ones stop working immediately.
              </p>
            </>
          )}
        </Drawer>
      )}
    </>
  )
}
