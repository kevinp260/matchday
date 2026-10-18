import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom'
import { getMe, updateMe } from '../api/me'
import { changePassword, AuthError } from '../api/auth'
import {
  getPositions,
  leaveTeam,
  updateMembership,
  type Availability,
  type PreferredFoot,
} from '../api/teams'
import { useMyMembership } from '../hooks/useMyMembership'
import { usePushNotifications } from '../hooks/usePushNotifications'
import {
  getNotificationPreferences,
  setNotificationPreference,
  type NotificationPreference,
} from '../api/push'
import Select from '../components/Select'
import DateInput from '../components/DateInput'
import PageHeaderAction, { type TeamLayoutContext } from '../components/PageHeaderAction'

const FOOT_OPTIONS: PreferredFoot[] = ['left', 'right', 'both']
const AVAILABILITY_OPTIONS: Availability[] = ['available', 'injured', 'unavailable']
const AVAILABILITY_SELECT_OPTIONS = AVAILABILITY_OPTIONS.map((a) => ({
  value: a,
  label: a[0].toUpperCase() + a.slice(1),
}))

export default function Settings() {
  const { id } = useParams<{ id: string }>()
  const teamId = id as string
  const navigate = useNavigate()
  const { teamName } = useOutletContext<TeamLayoutContext>()
  const queryClient = useQueryClient()
  const meQuery = useQuery({ queryKey: ['me'], queryFn: getMe })
  const { membership, membersQuery, isCoachOrAdmin } = useMyMembership(teamId)
  const push = usePushNotifications()
  const preferencesQuery = useQuery({
    queryKey: ['notification-preferences'],
    queryFn: getNotificationPreferences,
  })
  const preferenceMutation = useMutation({
    mutationFn: ({ type, enabled }: { type: string; enabled: boolean }) =>
      setNotificationPreference(type, enabled),
    onSuccess: (data) => queryClient.setQueryData(['notification-preferences'], data),
  })
  // The built-in test type is always on and not worth a switch.
  const notificationTypes = (preferencesQuery.data?.results ?? []).filter(
    (row: NotificationPreference) => !row.required && 'push' in row.channels,
  )
  const positionsQuery = useQuery({ queryKey: ['positions'], queryFn: getPositions })
  const [confirmingLeave, setConfirmingLeave] = useState(false)

  // Local edits override the fetched value until saved; before any edit,
  // each input just reflects whatever the API returned.
  const [nameOverride, setNameOverride] = useState<string>()
  const [footOverride, setFootOverride] = useState<PreferredFoot>()
  const name = nameOverride ?? meQuery.data?.name ?? ''
  const foot = footOverride ?? meQuery.data?.preferred_foot ?? ''

  const [jerseyOverride, setJerseyOverride] = useState<string>()
  const [codesOverride, setCodesOverride] = useState<string[]>()
  const [availabilityOverride, setAvailabilityOverride] = useState<Availability>()
  const [noteOverride, setNoteOverride] = useState<string>()
  const [availableFromOverride, setAvailableFromOverride] = useState<string>()
  const [captainOverride, setCaptainOverride] = useState<boolean>()

  const jerseyNumber = jerseyOverride ?? membership?.jersey_number?.toString() ?? ''
  const codes = codesOverride ?? membership?.positions.map((p) => p.code) ?? []
  const availability = availabilityOverride ?? membership?.availability ?? 'available'
  const note = noteOverride ?? membership?.availability_note ?? ''
  const availableFrom = availableFromOverride ?? membership?.available_from ?? ''
  const isCaptain = captainOverride ?? membership?.is_captain ?? false

  function toggleCode(code: string) {
    setCodesOverride(codes.includes(code) ? codes.filter((c) => c !== code) : [...codes, code])
  }

  const profileMutation = useMutation({
    mutationFn: () => updateMe({ name, preferred_foot: foot }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['me'] }),
  })

  const hasPassword = meQuery.data?.has_usable_password ?? true
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [passwordMismatch, setPasswordMismatch] = useState(false)

  const passwordMutation = useMutation({
    mutationFn: () => changePassword(newPassword, hasPassword ? currentPassword : undefined),
    onSuccess: () => {
      setCurrentPassword('')
      setNewPassword('')
      setConfirmNewPassword('')
      queryClient.invalidateQueries({ queryKey: ['me'] })
    },
  })

  function handlePasswordSubmit(e: FormEvent) {
    e.preventDefault()
    if (newPassword !== confirmNewPassword) {
      setPasswordMismatch(true)
      return
    }
    setPasswordMismatch(false)
    passwordMutation.mutate()
  }

  const teamDetailsMutation = useMutation({
    mutationFn: () =>
      updateMembership(membership!.id, {
        jersey_number: jerseyNumber ? Number(jerseyNumber) : null,
        position_codes: codes,
        availability,
        availability_note: note,
        available_from: availableFrom || null,
        ...(isCoachOrAdmin ? { is_captain: isCaptain } : {}),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['members', teamId] }),
  })

  const [tab, setTab] = useState<'player' | 'account'>('player')

  const isOnlyMember = membersQuery.data?.length === 1

  const leaveMutation = useMutation({
    mutationFn: () => leaveTeam(membership!.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teams'] })
      navigate('/teams')
    },
  })

  return (
    <div className="settings-content">
      <PageHeaderAction>
        <Link className="btn btn-ghost" to="/teams">
          My Teams
        </Link>
      </PageHeaderAction>

      <div className="seg" style={{ marginTop: 8 }} role="group" aria-label="Settings section">
        <button
          type="button"
          className={tab === 'player' ? 'on' : undefined}
          aria-pressed={tab === 'player'}
          onClick={() => setTab('player')}
        >
          Player
        </button>
        <button
          type="button"
          className={tab === 'account' ? 'on' : undefined}
          aria-pressed={tab === 'account'}
          onClick={() => setTab('account')}
        >
          Account
        </button>
      </div>

      {tab === 'player' && (
        <>
          <div className="inset" style={{ marginTop: 24 }}>
            <p className="label">
              Your name and preferred foot, shown wherever your squad sees you.
            </p>
          </div>

          <div className="card" style={{ marginTop: 16 }}>
            <div className="field">
              <label className="label" htmlFor="settings-name">
                Name
              </label>
              <input
                id="settings-name"
                type="text"
                value={name}
                onChange={(e) => setNameOverride(e.target.value)}
              />
            </div>
            <div className="field">
              <span className="label">Preferred foot</span>
              <div className="seg" role="group" aria-label="Preferred foot">
                {FOOT_OPTIONS.map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={foot === f ? 'on' : undefined}
                    aria-pressed={foot === f}
                    onClick={() => setFootOverride(f)}
                  >
                    {f[0].toUpperCase() + f.slice(1)}
                  </button>
                ))}
              </div>
            </div>
            {profileMutation.isError && <p className="error-text">Couldn't save changes.</p>}
            {profileMutation.isSuccess && <p className="label">Saved.</p>}
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => profileMutation.mutate()}
              disabled={profileMutation.isPending}
            >
              {profileMutation.isPending ? 'Saving…' : 'Save'}
            </button>
          </div>

          <div className="inset" style={{ marginTop: 24 }}>
            <h2>Team details</h2>
            <p className="label">
              Your jersey number, positions and availability for this team. Switch teams above if
              you're on more than one.
            </p>
          </div>

          {membersQuery.isLoading ? (
            <p className="inset">Loading…</p>
          ) : !membership ? (
            <p className="inset">You're not a member of this team.</p>
          ) : (
            <div className="card" style={{ marginTop: 16 }}>
              <div className="field-row">
                <div className="field">
                  <label className="label" htmlFor="settings-jersey">
                    Jersey number
                  </label>
                  <input
                    id="settings-jersey"
                    type="number"
                    min={0}
                    value={jerseyNumber}
                    onChange={(e) => setJerseyOverride(e.target.value)}
                  />
                </div>

                {isCoachOrAdmin && (
                  <div className="field">
                    <span className="label">Captain</span>
                    <button
                      type="button"
                      className={`pill captain-toggle${isCaptain ? ' sel' : ''}`}
                      aria-pressed={isCaptain}
                      onClick={() => setCaptainOverride(!isCaptain)}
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
                  {(positionsQuery.data ?? []).map((p) => {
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
                  <label className="label" htmlFor="settings-availability">
                    Availability
                  </label>
                  <Select
                    id="settings-availability"
                    label="Availability"
                    value={availability}
                    onChange={(v) => setAvailabilityOverride(v as Availability)}
                    options={AVAILABILITY_SELECT_OPTIONS}
                  />
                </div>

                <div className="field">
                  <label className="label" htmlFor="settings-from">
                    Available from (optional)
                  </label>
                  <DateInput
                    id="settings-from"
                    mode="date"
                    value={availableFrom}
                    onChange={setAvailableFromOverride}
                  />
                </div>
              </div>

              <div className="field">
                <label className="label" htmlFor="settings-note">
                  Note (optional)
                </label>
                <input
                  id="settings-note"
                  type="text"
                  placeholder="e.g. back in 2 weeks"
                  value={note}
                  onChange={(e) => setNoteOverride(e.target.value)}
                />
              </div>

              {teamDetailsMutation.isError && (
                <p className="error-text">Couldn't save team details.</p>
              )}
              {teamDetailsMutation.isSuccess && <p className="label">Saved.</p>}
              <button
                className="btn btn-primary"
                type="button"
                onClick={() => teamDetailsMutation.mutate()}
                disabled={teamDetailsMutation.isPending}
              >
                {teamDetailsMutation.isPending ? 'Saving…' : 'Save'}
              </button>
            </div>
          )}

          {membership && (
            <div className="card" style={{ marginTop: 16 }}>
              {!confirmingLeave ? (
                <button
                  className="btn btn-danger"
                  type="button"
                  onClick={() => setConfirmingLeave(true)}
                >
                  Leave team
                </button>
              ) : (
                <>
                  <p style={{ margin: '0 0 12px' }}>
                    {isOnlyMember
                      ? `You're the only member of ${teamName} -- leaving will permanently delete the team and all its history.`
                      : `Leave ${teamName}? You'll lose access to its schedule, squad and history.`}
                  </p>
                  {leaveMutation.isError && (
                    <p className="error-text">{leaveMutation.error.message}</p>
                  )}
                  <div className="inline-form">
                    <button
                      className="btn btn-danger"
                      type="button"
                      onClick={() => leaveMutation.mutate()}
                      disabled={leaveMutation.isPending}
                    >
                      {leaveMutation.isPending
                        ? 'Leaving…'
                        : isOnlyMember
                          ? 'Yes, delete the team'
                          : 'Yes, leave'}
                    </button>
                    <button
                      className="btn btn-ghost"
                      type="button"
                      onClick={() => setConfirmingLeave(false)}
                    >
                      Cancel
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </>
      )}

      {tab === 'account' && (
        <>
          <div className="inset" style={{ marginTop: 24 }}>
            <h2>Password</h2>
            <p className="label">
              {hasPassword
                ? 'Change the password you use to log in.'
                : "You don't have a password yet -- you're signed in with Google. Set one if you'd also like to log in with email and password."}
            </p>
          </div>

          <div className="card" style={{ marginTop: 16 }}>
            <form onSubmit={handlePasswordSubmit}>
              {hasPassword && (
                <div className="field">
                  <label className="label" htmlFor="settings-current-password">
                    Current password
                  </label>
                  <input
                    id="settings-current-password"
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    required
                  />
                </div>
              )}
              <div className="field">
                <label className="label" htmlFor="settings-new-password">
                  {hasPassword ? 'New password' : 'Password'}
                </label>
                <input
                  id="settings-new-password"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="settings-confirm-password">
                  Confirm {hasPassword ? 'new password' : 'password'}
                </label>
                <input
                  id="settings-confirm-password"
                  type="password"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  required
                />
              </div>
              {passwordMismatch && <p className="error-text">Passwords don't match.</p>}
              {passwordMutation.isError && (
                <p className="error-text">
                  {passwordMutation.error instanceof AuthError
                    ? passwordMutation.error.errors.map((err) => err.message).join(' ')
                    : 'Something went wrong.'}
                </p>
              )}
              {passwordMutation.isSuccess && <p className="label">Saved.</p>}
              <button
                className="btn btn-primary"
                type="submit"
                disabled={passwordMutation.isPending}
              >
                {passwordMutation.isPending
                  ? 'Saving…'
                  : hasPassword
                    ? 'Change password'
                    : 'Set password'}
              </button>
            </form>
          </div>

          <div className="inset" style={{ marginTop: 24 }}>
            <h2>Notifications</h2>
            <p className="label">
              Get push notifications for new fixtures, reminders before kick-off, announcements and
              when you're picked in a squad.
            </p>
          </div>

          <div className="card" style={{ marginTop: 16 }}>
            {push.status === 'unsupported' ? (
              <p className="label">Push notifications aren't supported in this browser.</p>
            ) : push.status === 'ios-needs-install' ? (
              <p className="label">
                Add Matchday to your Home Screen first (Share → Add to Home Screen), then come
                back here to turn notifications on.
              </p>
            ) : push.permission === 'denied' ? (
              <p className="label">
                Notifications are blocked for this site -- enable them in your browser's site
                settings to turn this on.
              </p>
            ) : (
              <>
                <p className="label">
                  {push.subscribed
                    ? 'Notifications are on for this device.'
                    : 'Notifications are off for this device.'}
                </p>
                {push.error && <p className="error-text">{push.error}</p>}
                {push.testMessage && <p className="label">{push.testMessage}</p>}
                <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
                  <button
                    className={`btn ${push.subscribed ? 'btn-ghost' : 'btn-primary'}`}
                    type="button"
                    onClick={() => (push.subscribed ? push.disable() : push.enable())}
                    disabled={push.loading}
                  >
                    {push.loading
                      ? 'Working…'
                      : push.subscribed
                        ? 'Turn off'
                        : 'Turn on notifications'}
                  </button>
                  {push.subscribed && (
                    <button
                      className="btn btn-ghost"
                      type="button"
                      onClick={() => push.sendTest()}
                      disabled={push.loading}
                    >
                      Send a test
                    </button>
                  )}
                </div>
              </>
            )}
          </div>

          {notificationTypes.length > 0 && (
            <>
              <div className="inset" style={{ marginTop: 16 }}>
                <p className="label">
                  Choose what to be notified about. This applies to all your devices.
                </p>
              </div>
              <div className="list-stack">
                {notificationTypes.map((row) => (
                  <label key={row.type} className="row" style={{ cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={row.channels.push}
                      disabled={preferenceMutation.isPending}
                      onChange={(e) =>
                        preferenceMutation.mutate({ type: row.type, enabled: e.target.checked })
                      }
                    />
                    <span className="grow t1">{row.description || row.type}</span>
                  </label>
                ))}
              </div>
              {preferenceMutation.isError && (
                <p className="error-text inset" style={{ marginTop: 8 }}>
                  Couldn't save that change.
                </p>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}
