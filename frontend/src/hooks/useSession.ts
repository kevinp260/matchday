import { useQuery, useQueryClient } from '@tanstack/react-query'
import { bootstrapCsrf, getSession, type SessionUser } from '../api/auth'

export const SESSION_QUERY_KEY = ['session']

export function useSession() {
  return useQuery<SessionUser | null>({
    queryKey: SESSION_QUERY_KEY,
    queryFn: async () => {
      await bootstrapCsrf()
      return getSession()
    },
  })
}

export function useRefreshSession() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: SESSION_QUERY_KEY })
}
