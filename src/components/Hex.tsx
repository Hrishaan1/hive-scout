import type { CSSProperties, ReactNode } from 'react';
import type { Alliance } from '../lib/db';
import { hexClassFor } from '../lib/format';

interface HexProps {
  children: ReactNode;
  tone?: Alliance | 'honey' | 'soft';
  size?: number;
  className?: string;
  title?: string;
}

export function Hex({ children, tone = 'honey', size = 44, className = '', title }: HexProps) {
  const style = { '--hex-size': `${size}px` } as CSSProperties;
  return (
    <span className={`hex hex-${tone} ${className}`} style={style} title={title}>
      <span className="hex-text">{children}</span>
    </span>
  );
}

export function TeamHex({ team, alliance, size = 44 }: { team: number; alliance: Alliance; size?: number }) {
  return (
    <Hex tone={alliance} size={size} className={hexClassFor(team)} title={`Team ${team}`}>
      {team}
    </Hex>
  );
}
