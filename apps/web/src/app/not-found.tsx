import Link from 'next/link';
import { Card } from '@buildmate/ui';

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <Card className="max-w-md text-center">
        <p className="text-sm font-semibold text-amber-700">404</p>
        <h1 className="mt-1 text-xl font-bold text-slate-900">Page not found</h1>
        <p className="mt-2 text-sm text-slate-600">
          The page or resource you requested does not exist or may have moved.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex h-10 items-center justify-center rounded-lg bg-amber-600 px-4 text-sm font-medium text-white hover:bg-amber-700"
        >
          Back to BuildMate
        </Link>
      </Card>
    </div>
  );
}
