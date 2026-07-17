import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, Outlet, useLocation, useNavigate, useParams } from 'react-router-dom'
import { getTeam, listTeams } from '../api/teams'
import {
  ChevronDownIcon,
  HomeIcon,
  RatingsIcon,
  ScheduleIcon,
  SquadIcon,
  TacticsIcon,
} from '../components/NavIcons'
import Select from '../components/Select'
import { usePageTitle } from '../hooks/usePageTitle'

const NAV_ITEMS: { key: string; to: string; label: string; Icon: (props: { className?: string }) => React.JSX.Element }[] = [
  { key: 'home', to: '', label: 'Home', Icon: HomeIcon },
  { key: 'schedule', to: 'schedule', label: 'Schedule', Icon: ScheduleIcon },
  { key: 'squad', to: 'squad', label: 'Squad', Icon: SquadIcon },
  { key: 'tactics', to: 'tactics', label: 'Tactics', Icon: TacticsIcon },
  { key: 'ratings', to: 'ratings', label: 'Ratings', Icon: RatingsIcon },
]

const PAGE_TITLES: Record<string, string> = {
  home: 'Home',
  schedule: 'Schedule',
  squad: 'Squad',
  tactics: 'Tactics',
  ratings: 'Ratings',
  settings: 'My Profile',
}

// Relative paths that are scoped to a team, not to a specific event/member
// within it -- safe to replay against a different team when switching.
const TEAM_LEVEL_PATHS = new Set(['', 'schedule', 'squad', 'tactics', 'ratings', 'settings', 'ratings/attributes'])

function buildSwitchPath(pathname: string, currentTeamId: string, newTeamId: string): string {
  const rest = pathname.slice(`/teams/${currentTeamId}`.length)
  const relative = rest.replace(/^\//, '')
  if (TEAM_LEVEL_PATHS.has(relative)) {
    return `/teams/${newTeamId}${rest}`
  }
  return `/teams/${newTeamId}`
}

// Plain prefix matching (e.g. NavLink's default isActive) would mark
// "Schedule" active on /schedule/:eventId/tactics too, since that path
// starts with /schedule -- resolve the nav item explicitly from the path
// instead so the event-scoped tactics/ratings sub-routes light up their
// own destination, not the Schedule one they happen to be nested under.
function resolveActiveNavKey(pathname: string, teamId: string): string {
  const rest = pathname.slice(`/teams/${teamId}`.length)
  if (rest === '' || rest === '/') return 'home'
  if (/^\/schedule\/[^/]+\/tactics\/?$/.test(rest)) return 'tactics'
  if (/^\/schedule\/[^/]+\/ratings\/?$/.test(rest)) return 'ratings'
  if (rest.startsWith('/schedule')) return 'schedule'
  if (rest.startsWith('/squad')) return 'squad'
  if (rest.startsWith('/tactics')) return 'tactics'
  if (rest.startsWith('/ratings')) return 'ratings'
  if (rest.startsWith('/settings')) return 'settings'
  return ''
}

export default function TeamLayout() {
  const { id } = useParams<{ id: string }>()
  const teamId = id as string
  const navigate = useNavigate()
  const location = useLocation()
  const activeKey = resolveActiveNavKey(location.pathname, teamId)
  const teamQuery = useQuery({ queryKey: ['team', teamId], queryFn: () => getTeam(teamId) })
  const teamsQuery = useQuery({ queryKey: ['teams'], queryFn: listTeams })
  const [headerActionsNode, setHeaderActionsNode] = useState<HTMLDivElement | null>(null)
  const [subtitleOverride, setSubtitleOverride] = useState<string | null>(null)
  const [titleOverride, setTitleOverride] = useState<string | null>(null)

  const teamName = teamQuery.data?.name ?? 'Team'
  const subtitle = subtitleOverride ?? teamName
  const title = titleOverride ?? PAGE_TITLES[activeKey] ?? teamName
  usePageTitle(title === teamName ? teamName : `${title} · ${teamName}`)

  return (
    <div className="page-shell team-shell">
      <aside className="sidebar-nav">
        <span className="app-header-brand">Matchday</span>
        {NAV_ITEMS.map((item) => (
          <Link key={item.key} to={item.to} className={activeKey === item.key ? 'on' : undefined}>
            {item.label}
          </Link>
        ))}
        <div className="sidebar-nav-divider" />
        <Link to="settings">My Profile</Link>
      </aside>

      <div className="team-main">
        <div className="page-header">
          <div className="page-header-title">
            <div>
              <h1>{title}</h1>
              {!subtitleOverride && (teamsQuery.data?.length ?? 0) > 1 ? (
                <Select
                  label="Switch team"
                  value={teamId}
                  onChange={(newTeamId) =>
                    navigate(buildSwitchPath(location.pathname, teamId, newTeamId))
                  }
                  options={(teamsQuery.data ?? []).map((team) => ({
                    value: team.id,
                    label: team.name,
                  }))}
                  customTrigger={
                    <>
                      <span>{subtitle}</span>
                      <ChevronDownIcon />
                    </>
                  }
                  triggerClassName="page-header-subtitle team-switch-trigger"
                />
              ) : (
                <p className="page-header-subtitle">{subtitle}</p>
              )}
            </div>
          </div>
          <div className="page-header-actions" ref={setHeaderActionsNode} />
        </div>

        <nav className="nav">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.key}
              to={item.to}
              aria-label={item.label}
              className={activeKey === item.key ? 'on' : undefined}
            >
              <item.Icon />
            </Link>
          ))}
        </nav>

        <div style={{ marginTop: 16 }}>
          <Outlet context={{ headerActionsNode, teamName, setSubtitleOverride, setTitleOverride }} />
        </div>
      </div>
    </div>
  )
}
