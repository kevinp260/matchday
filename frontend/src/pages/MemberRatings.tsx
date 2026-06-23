import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useOutletContext, useParams } from 'react-router-dom'
import { getMemberRatings, listRatingAttributes, setMemberRating, type RatingAttribute } from '../api/ratings'
import { useMyMembership } from '../hooks/useMyMembership'
import PageHeaderSubtitle from '../components/PageHeaderSubtitle'
import PageHeaderAction, { type TeamLayoutContext } from '../components/PageHeaderAction'

export default function MemberRatings() {
  const { id, membershipId } = useParams<{ id: string; membershipId: string }>()
  const teamId = id as string
  const targetMembershipId = membershipId as string
  const queryClient = useQueryClient()
  const { membersQuery, isCoachOrAdmin } = useMyMembership(teamId)
  const { teamName } = useOutletContext<TeamLayoutContext>()

  const [values, setValues] = useState<Record<string, string>>({})

  const attributesQuery = useQuery({
    queryKey: ['rating-attributes', teamId],
    queryFn: () => listRatingAttributes(teamId),
  })
  const ratingsQuery = useQuery({
    queryKey: ['ratings', targetMembershipId],
    queryFn: () => getMemberRatings(targetMembershipId),
    retry: false,
  })

  const targetMember = membersQuery.data?.find((m) => m.id === targetMembershipId)
  const playerName = targetMember ? targetMember.user.name || targetMember.user.email : 'Player'

  const rateMutation = useMutation({
    mutationFn: ({ attributeId, value }: { attributeId: string; value: number }) =>
      setMemberRating(targetMembershipId, { attribute: attributeId, value }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['ratings', targetMembershipId] }),
  })

  function valueFor(attr: RatingAttribute): string {
    if (values[attr.id] !== undefined) return values[attr.id]
    const existing = ratingsQuery.data?.find((r) => r.attribute === attr.id)
    return existing ? existing.value.toString() : ''
  }

  if (ratingsQuery.isError) {
    return (
      <div>
        <PageHeaderSubtitle text={`${teamName} - ${playerName}`} />
        <PageHeaderAction>
          <Link className="btn btn-ghost" to={`/teams/${teamId}/ratings`}>
            ← Ratings
          </Link>
        </PageHeaderAction>
        <p className="inset error-text">You don't have access to this player's ratings.</p>
      </div>
    )
  }

  const activeAttributes = (attributesQuery.data ?? []).filter((a) => a.is_active)

  return (
    <div>
      <PageHeaderSubtitle text={`${teamName} - ${playerName}`} />
      <PageHeaderAction>
        <Link className="btn btn-ghost" to={`/teams/${teamId}/ratings`}>
          ← Ratings
        </Link>
      </PageHeaderAction>

      <div className="divided-list" style={{ marginTop: 12 }}>
        {activeAttributes.map((attr) => (
          <div key={attr.id} className="divided-list-item">
            <div className="grow t1">{attr.name}</div>
            {isCoachOrAdmin ? (
              <input
                type="number"
                min={0}
                max={attr.scale_max}
                style={{ width: 80 }}
                value={valueFor(attr)}
                onChange={(e) => setValues((v) => ({ ...v, [attr.id]: e.target.value }))}
                onBlur={() => {
                  const v = valueFor(attr)
                  if (v !== '') rateMutation.mutate({ attributeId: attr.id, value: Number(v) })
                }}
              />
            ) : (
              <span className="num">
                {valueFor(attr) || '—'} <span className="t2">/ {attr.scale_max}</span>
              </span>
            )}
          </div>
        ))}
        {activeAttributes.length === 0 && (
          <p className="divided-list-item" style={{ margin: 0 }}>
            No active attributes yet.
          </p>
        )}
      </div>
    </div>
  )
}
