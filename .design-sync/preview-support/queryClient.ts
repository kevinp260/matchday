import { QueryClient } from '@tanstack/react-query'

// Shared client for the cfg.provider chain — components that call
// useQuery/useMutation/useQueryClient need one in context to avoid throwing
// when rendered standalone in a preview card.
export const previewQueryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
})
