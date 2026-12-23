import Link from 'next/link';
import { Hammer } from 'lucide-react';

export interface BrandMarkProps {
  tone?: 'light' | 'dark';
}

export function BrandMark({ tone = 'light' }: BrandMarkProps) {
  return (
    <Link
      href="/"
      className={`inline-flex items-center gap-2.5 font-bold tracking-tight ${
        tone === 'dark' ? 'text-white' : 'text-slate-900'
      }`}
    >
      <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-amber-600 text-white">
        <Hammer className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="text-lg">
        Build<span className={tone === 'dark' ? 'text-amber-400' : 'text-amber-600'}>Mate</span>
      </span>
    </Link>
  );
}
