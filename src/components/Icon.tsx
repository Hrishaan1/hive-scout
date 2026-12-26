interface IconProps {
  name: IconName;
  size?: number;
  className?: string;
}

export type IconName =
  | 'target'
  | 'podium'
  | 'list'
  | 'download'
  | 'check'
  | 'back'
  | 'next'
  | 'down'
  | 'close'
  | 'refresh'
  | 'plus'
  | 'cloud'
  | 'offline'
  | 'edit'
  | 'menu'
  | 'team'
  | 'calendar'
  | 'settings'
  | 'copy'
  | 'share'
  | 'qr'
  | 'warning'
  | 'trash'
  | 'switch';

const PATHS: Record<IconName, React.ReactNode> = {
  target: (
    <>
      <circle cx="12" cy="12" r="7.5" />
      <circle cx="12" cy="12" r="2.4" />
      <path d="M12 2v3.2M12 18.8V22M2 12h3.2M18.8 12H22" />
    </>
  ),
  podium: (
    <>
      <path d="M4.5 20v-8.5h4V20M10 20V4h4v16M15.5 20v-6h4v6M3 20h18" />
    </>
  ),
  list: (
    <>
      <path d="M8.5 6.5h12M8.5 12h12M8.5 17.5h12" />
      <path d="M3.8 6.5h.02M3.8 12h.02M3.8 17.5h.02" strokeWidth="2.8" />
    </>
  ),
  download: (
    <>
      <path d="M12 3.5v11.5M7.5 10.5L12 15l4.5-4.5M4.5 20h15" />
    </>
  ),
  check: <path d="M4.5 12.8l4.8 4.7L19.5 6.7" strokeWidth="2.8" />,
  back: <path d="M14.5 5.5L8 12l6.5 6.5" strokeWidth="2.4" />,
  next: <path d="M9.5 5.5L16 12l-6.5 6.5" strokeWidth="2.4" />,
  down: <path d="M5.5 9.5L12 16l6.5-6.5" strokeWidth="2.4" />,
  close: <path d="M6 6l12 12M18 6L6 18" strokeWidth="2.4" />,
  refresh: <path d="M20 12a8 8 0 10-2.6 5.9M20 5.5v5h-5" />,
  plus: <path d="M12 5v14M5 12h14" strokeWidth="2.8" />,
  cloud: <path d="M7.5 18.5h9.7a4 4 0 00.9-7.9A6 6 0 006.6 9.2 4.7 4.7 0 007.5 18.5z" />,
  offline: (
    <>
      <path d="M7.5 18.5h9.7a4 4 0 001-7.9A6 6 0 006.6 9.2 4.7 4.7 0 007.5 18.5z" />
      <path d="M4 4l16 16" strokeWidth="2.4" />
    </>
  ),
  edit: <path d="M4 20h4l10.5-10.5a2.1 2.1 0 00-3-3L5 17v3zM13.5 7.5l3 3" />,
  menu: <path d="M4 6.5h16M4 12h16M4 17.5h16" strokeWidth="2.6" />,
  team: (
    <>
      <circle cx="9" cy="8.5" r="3.2" />
      <path d="M3 20c0-3.2 2.7-5.5 6-5.5s6 2.3 6 5.5" />
      <path d="M16 5.6a3.2 3.2 0 010 6M18 14.9c1.8.8 3 2.5 3 5.1" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="0" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </>
  ),
  copy: (
    <>
      <rect x="8.5" y="8.5" width="11" height="12" rx="0" />
      <path d="M15.5 8.5V5.5h-11v11h3" />
    </>
  ),
  share: (
    <>
      <path d="M12 3.5v11M8 7.5L12 3.5l4 4M6 11.5v8.5h12v-8.5" />
    </>
  ),
  qr: (
    <>
      <rect x="3.5" y="3.5" width="6.5" height="6.5" />
      <rect x="14" y="3.5" width="6.5" height="6.5" />
      <rect x="3.5" y="14" width="6.5" height="6.5" />
      <path d="M14 14h3v3h-3zM20.5 14v.01M14 20.5h.01M20.5 17.5v3h-3" />
    </>
  ),
  warning: (
    <>
      <path d="M12 3.5l9.5 16.5h-19z" />
      <path d="M12 10v4.5M12 17.2v.01" strokeWidth="2.6" />
    </>
  ),
  trash: (
    <>
      <path d="M4 7h16M9 7V4.5h6V7M6.5 7l.9 12.5h9.2L17.5 7" />
      <path d="M10 10.5v6M14 10.5v6" />
    </>
  ),
  switch: <path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4" />,
};

export function Icon({ name, size = 24, className }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}

/** FirstPick mark: a scorebug tile split red and blue, F and P in cream, amber ticks. */
export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <rect width="64" height="64" rx="8" fill="#ffb400" />
      <rect x="3" y="3" width="58" height="58" fill="#14120f" />
      <rect x="6" y="6" width="26" height="40" fill="#e63329" />
      <rect x="32" y="6" width="26" height="40" fill="#1f4fd8" />
      <g fill="#fff9ec">
        <rect x="12" y="14" width="5" height="32" />
        <rect x="12" y="14" width="15" height="5" />
        <rect x="12" y="24" width="11" height="5" />
        <rect x="38" y="14" width="5" height="32" />
        <rect x="38" y="14" width="15" height="5" />
        <rect x="38" y="24" width="10" height="5" />
        <rect x="48" y="14" width="5" height="15" />
      </g>
      <rect x="6" y="46" width="52" height="12" fill="#14120f" />
      <g fill="#ffb400">
        <rect x="10" y="50" width="6" height="4" />
        <rect x="20" y="50" width="6" height="4" />
        <rect x="30" y="50" width="6" height="4" />
        <rect x="40" y="50" width="6" height="4" />
        <rect x="50" y="50" width="4" height="4" />
      </g>
    </svg>
  );
}
