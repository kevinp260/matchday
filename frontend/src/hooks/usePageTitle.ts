import { useEffect } from 'react'

const BASE_TITLE = 'Matchday'

/** Keeps the document title in sync with the screen -- browser tabs and
 * history entries otherwise all read just "Matchday". */
export function usePageTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} · ${BASE_TITLE}` : BASE_TITLE
    return () => {
      document.title = BASE_TITLE
    }
  }, [title])
}
