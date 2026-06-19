import { useEffect } from 'react'
import { useOutletContext } from 'react-router-dom'
import type { TeamLayoutContext } from './PageHeaderAction'

// Overrides the header's default title (the page name, e.g. "Ratings")
// with custom text, e.g. "Rating attributes" on the attribute-management
// sub-page. Same safe pattern as PageHeaderSubtitle -- a primitive string,
// not JSX, so it can live in an effect without a re-render loop risk.
export default function PageHeaderTitle({ text }: { text: string | null }) {
  const ctx = useOutletContext<TeamLayoutContext>()
  const setTitleOverride = ctx?.setTitleOverride

  useEffect(() => {
    setTitleOverride?.(text)
    return () => setTitleOverride?.(null)
  }, [text, setTitleOverride])

  return null
}
