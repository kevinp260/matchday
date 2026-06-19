import { Link, useParams } from 'react-router-dom'
import { useMyMembership } from '../hooks/useMyMembership'
import PageHeaderAction from '../components/PageHeaderAction'

export default function TeamRatingsLanding() {
  const { id } = useParams<{ id: string }>()
  const teamId = id as string
  const { membersQuery, isCoachOrAdmin } = useMyMembership(teamId)

  return (
    <div>
      {isCoachOrAdmin && (
        <PageHeaderAction>
          <Link className="btn btn-ghost" to="attributes">
            Manage attributes
          </Link>
        </PageHeaderAction>
      )}

      <p className="inset">Select a player to view or edit their ratings.</p>
      <div className="divided-list">
        {membersQuery.data?.map((m) => (
          <Link key={m.id} to={`/teams/${teamId}/ratings/${m.id}`} className="divided-list-item">
            <div className="avatar">{(m.user.name || m.user.email).slice(0, 2).toUpperCase()}</div>
            <div className="grow">
              <div className="t1">{m.user.name || m.user.email}</div>
              <div className="t2">{m.role}</div>
            </div>
          </Link>
        ))}
        {membersQuery.data?.length === 0 && (
          <p className="divided-list-item" style={{ margin: 0 }}>
            No squad members yet.
          </p>
        )}
      </div>
    </div>
  )
}
