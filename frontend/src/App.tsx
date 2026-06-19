import { Route, Routes } from 'react-router-dom'
import RequireAuth from './RequireAuth'
import AuthPage from './pages/AuthPage'
import TeamsList from './pages/TeamsList'
import TeamLayout from './pages/TeamLayout'
import TeamHome from './pages/TeamHome'
import TeamSquad from './pages/TeamSquad'
import TeamSchedule from './pages/TeamSchedule'
import TeamTacticsLanding from './pages/TeamTacticsLanding'
import TeamRatingsLanding from './pages/TeamRatingsLanding'
import EventDetail from './pages/EventDetail'
import TacticsBoard from './pages/TacticsBoard'
import MemberRatings from './pages/MemberRatings'
import ManageRatingAttributes from './pages/ManageRatingAttributes'
import RateSquad from './pages/RateSquad'
import JoinInvite from './pages/JoinInvite'
import Settings from './pages/Settings'

function App() {
  return (
    <Routes>
      <Route path="/" element={<AuthPage />} />
      <Route
        path="/teams"
        element={
          <RequireAuth>
            <TeamsList />
          </RequireAuth>
        }
      />
      <Route
        path="/teams/:id"
        element={
          <RequireAuth>
            <TeamLayout />
          </RequireAuth>
        }
      >
        <Route index element={<TeamHome />} />
        <Route path="squad" element={<TeamSquad />} />
        <Route path="schedule" element={<TeamSchedule />} />
        <Route path="schedule/:eventId" element={<EventDetail />} />
        <Route path="schedule/:eventId/tactics" element={<TacticsBoard />} />
        <Route path="schedule/:eventId/ratings" element={<RateSquad />} />
        <Route path="tactics" element={<TeamTacticsLanding />} />
        <Route path="ratings" element={<TeamRatingsLanding />} />
        <Route path="ratings/attributes" element={<ManageRatingAttributes />} />
        <Route path="ratings/:membershipId" element={<MemberRatings />} />
        <Route path="settings" element={<Settings />} />
      </Route>
      <Route path="/join/:token" element={<JoinInvite />} />
    </Routes>
  )
}

export default App
