import type { CSSProperties } from 'react';
import type { Alliance } from '../lib/db';
import { numClass } from '../lib/format';

interface TeamTagProps {
  team: number;
  tone: Alliance | 'ink' | 'amber' | 'paper';
  size?: number;
  className?: string;
}

/** Square scoreboard-style team block: hard edges, mono numerals, colour by alliance. */
export function TeamTag({ team, tone, size = 46, className = '' }: TeamTagProps) {
  const style = { '--tag-size': `${size}px` } as CSSProperties;
  return (
    <span className={`tag tag-${tone} ${numClass(team)} ${className}`} style={style} title={`Team ${team}`}>
      <span className="tag-num">{team}</span>
    </span>
  );
}

interface BlockTagProps {
  children: React.ReactNode;
  tone?: 'ink' | 'amber' | 'paper' | 'red' | 'blue';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/** A small hard-edged label block (match codes, slot labels, stamps). */
export function BlockTag({ children, tone = 'ink', size = 'md', className = '' }: BlockTagProps) {
  return <span className={`block-tag block-${tone} block-${size} ${className}`}>{children}</span>;
}
