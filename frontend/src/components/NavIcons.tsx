type IconProps = { className?: string }

const COMMON = {
  width: 22,
  height: 22,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
}

export function HomeIcon({ className }: IconProps) {
  return (
    <svg {...COMMON} className={className}>
      <path d="M3 11.5 12 4l9 7.5" />
      <path d="M5.5 10v9h13v-9" />
      <path d="M9.5 19v-5.5h5V19" />
    </svg>
  )
}

export function ScheduleIcon({ className }: IconProps) {
  return (
    <svg {...COMMON} className={className}>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
      <path d="M3.5 9.5h17" />
      <path d="M8 3v4M16 3v4" />
    </svg>
  )
}

export function SquadIcon({ className }: IconProps) {
  return (
    <svg {...COMMON} className={className}>
      <circle cx="9" cy="8.5" r="3" />
      <path d="M3.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5" />
      <circle cx="17" cy="9" r="2.4" />
      <path d="M15.5 14.2c2.4.3 4 1.9 4.5 3.6" />
    </svg>
  )
}

export function TacticsIcon({ className }: IconProps) {
  return (
    <svg {...COMMON} className={className}>
      <rect x="4" y="3.5" width="16" height="17" rx="2" />
      <circle cx="12" cy="8" r="1.6" />
      <circle cx="7.5" cy="13" r="1.6" />
      <circle cx="16.5" cy="13" r="1.6" />
      <circle cx="12" cy="17.5" r="1.6" />
    </svg>
  )
}

export function RatingsIcon({ className }: IconProps) {
  return (
    <svg {...COMMON} className={className}>
      <path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z" />
    </svg>
  )
}

export function EditIcon({ className }: IconProps) {
  return (
    <svg {...COMMON} width={18} height={18} className={className}>
      <path d="M15.5 4.5 19 8l-9.5 9.5L5 18l.5-4.5z" />
      <path d="M13.5 6.5 17 10" />
    </svg>
  )
}

export function PlusIcon({ className }: IconProps) {
  return (
    <svg {...COMMON} width={18} height={18} className={className}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

export function ChevronDownIcon({ className }: IconProps) {
  return (
    <svg {...COMMON} width={16} height={16} className={className}>
      <path d="M5 9l7 7 7-7" />
    </svg>
  )
}

export function ChevronLeftIcon({ className }: IconProps) {
  return (
    <svg {...COMMON} width={18} height={18} className={className}>
      <path d="M15 5l-7 7 7 7" />
    </svg>
  )
}

export function ChevronRightIcon({ className }: IconProps) {
  return (
    <svg {...COMMON} width={18} height={18} className={className}>
      <path d="M9 5l7 7-7 7" />
    </svg>
  )
}
