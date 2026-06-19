import { useQuery } from '@tanstack/react-query'
import { listMembers } from '../api/teams'
import { useSession } from './useSession'

export function useMyMembership(teamId: string) {
  const session = useSession()
  const membersQuery = useQuery({
    queryKey: ['members', teamId],
    queryFn: () => listMembers(teamId),
  })
  const membership = membersQuery.data?.find((m) => m.user.id === session.data?.id)
  const isCoachOrAdmin = membership?.role === 'coach' || membership?.role === 'admin'
  return { membersQuery, membership, isCoachOrAdmin }
}
