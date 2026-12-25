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
  | 'close'
  | 'refresh'
  | 'plus'
  | 'cloud'
  | 'offline'
  | 'edit'
  | 'share';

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
  check: <path d="M4.5 12.8l4.8 4.7L19.5 6.7" strokeWidth="2.6" />,
  back: <path d="M14.5 5.5L8 12l6.5 6.5" strokeWidth="2.4" />,
  next: <path d="M9.5 5.5L16 12l-6.5 6.5" strokeWidth="2.4" />,
  close: <path d="M6 6l12 12M18 6L6 18" strokeWidth="2.4" />,
  refresh: <path d="M20 12a8 8 0 10-2.6 5.9M20 5.5v5h-5" />,
  plus: <path d="M12 5v14M5 12h14" strokeWidth="2.6" />,
  cloud: <path d="M7.5 18.5h9.7a4 4 0 00.9-7.9A6 6 0 006.6 9.2 4.7 4.7 0 007.5 18.5z" />,
  offline: (
    <>
      <path d="M7.5 18.5h9.7a4 4 0 001-7.9A6 6 0 006.6 9.2 4.7 4.7 0 007.5 18.5z" />
      <path d="M4 4l16 16" strokeWidth="2.4" />
    </>
  ),
  edit: <path d="M4 20h4l10.5-10.5a2.1 2.1 0 00-3-3L5 17v3zM13.5 7.5l3 3" />,
  share: (
    <>
      <path d="M12 3.5v11M8 7.5L12 3.5l4 4M6 11.5v8.5h12v-8.5" />
    </>
  ),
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
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}

export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="bm-bg" cx="50%" cy="44%" r="70%">
          <stop offset="0" stopColor="#6a3d0c" />
          <stop offset=".55" stopColor="#1f160c" />
          <stop offset="1" stopColor="#120d08" />
        </radialGradient>
        <linearGradient id="bm-honey" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffde74" />
          <stop offset="1" stopColor="#f09e14" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#bm-bg)" />
      <path d="M32 11l16.5 9.5v19L32 49 15.5 39.5v-19z" fill="url(#bm-honey)" />
      <path d="M25 22h4.6v8h4.8v-8H39v20h-4.6v-7.6h-4.8V42H25z" fill="#1a1108" />
    </svg>
  );
}
