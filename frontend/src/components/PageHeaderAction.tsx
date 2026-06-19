import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useOutletContext } from 'react-router-dom'

export interface TeamLayoutContext {
  headerActionsNode: HTMLDivElement | null
  teamName: string
  setSubtitleOverride: (text: string | null) => void
  setTitleOverride: (text: string | null) => void
}

export default function PageHeaderAction({ children }: { children: ReactNode }) {
  const ctx = useOutletContext<TeamLayoutContext>()
  if (!ctx?.headerActionsNode) return null
  return createPortal(children, ctx.headerActionsNode)
}
