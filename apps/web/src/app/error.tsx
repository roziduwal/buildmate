'use client';

import { Button, Card } from '@buildmate/ui';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <Card className="max-w-md text-center">
        <h2 className="text-lg font-semibold text-slate-900">Something went wrong</h2>
        <p className="mt-2 text-sm text-slate-600">
          An unexpected error occurred while loading this page.
          {error.digest ? ` (Ref: ${error.digest})` : ''}
        </p>
        <div className="mt-5">
          <Button onClick={reset}>Try again</Button>
        </div>
      </Card>
    </div>
  );
}
