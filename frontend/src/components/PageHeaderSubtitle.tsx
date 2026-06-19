import { useEffect } from 'react'
import { useOutletContext } from 'react-router-dom'
import type { TeamLayoutContext } from './PageHeaderAction'

// Overrides the header's default subtitle (the team name) with custom
// text, e.g. "<team> - <player>" on a member's ratings page. Takes only
// a primitive string -- unlike PageHeaderAction's portaled JSX, a plain
// string is stable across renders by value, so this can safely live in
// an effect without the "new object every render" loop risk.
export default function PageHeaderSubtitle({ text }: { text: string | null }) {
  const ctx = useOutletContext<TeamLayoutContext>()
  const setSubtitleOverride = ctx?.setSubtitleOverride

  useEffect(() => {
    setSubtitleOverride?.(text)
    return () => setSubtitleOverride?.(null)
  }, [text, setSubtitleOverride])

  return null
}
