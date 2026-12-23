'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Button, Card } from '@buildmate/ui';
import { ApiClientError, apiRequest } from '@/lib/api-client';

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token');
  const [status, setStatus] = useState<'idle' | 'verifying' | 'success' | 'error'>(
    token ? 'verifying' : 'idle',
  );
  const [message, setMessage] = useState<string | null>(null);
  const [resendEmail, setResendEmail] = useState('');
  const [resendNotice, setResendNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    apiRequest<{ verified: true }>('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    })
      .then(() => {
        if (!active) return;
        setStatus('success');
        setMessage('Your email address has been verified. You can now sign in.');
      })
      .catch((err) => {
        if (!active) return;
        setStatus('error');
        setMessage(
          err instanceof ApiClientError ? err.message : 'Verification link is invalid or expired.',
        );
      });
    return () => {
      active = false;
    };
  }, [token]);

  async function handleResend(event: FormEvent) {
    event.preventDefault();
    setResendNotice(null);
    const res = await apiRequest<{ message: string }>('/auth/resend-verification', {
      method: 'POST',
      body: JSON.stringify({ email: resendEmail }),
    });
    setResendNotice(res.data.message);
  }

  return (
    <Card className="p-8">
      <h2 className="text-2xl font-bold text-slate-900">Email verification</h2>
      {status === 'verifying' ? (
        <p className="mt-4 text-sm text-slate-600">Verifying your token...</p>
      ) : null}
      {status === 'success' ? (
        <div role="status" className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          {message}
          <div className="mt-3">
            <Link href="/login" className="font-medium underline">
              Sign in now
            </Link>
          </div>
        </div>
      ) : null}
      {status === 'error' ? (
        <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {message}
        </div>
      ) : null}

      {status !== 'success' ? (
        <form onSubmit={(e) => void handleResend(e)} className="mt-6 space-y-3 border-t border-slate-200 pt-5">
          <p className="text-sm font-medium text-slate-700">Need a new verification link?</p>
          <input
            type="email"
            required
            placeholder="you@example.com"
            value={resendEmail}
            onChange={(e) => setResendEmail(e.target.value)}
            className="block h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
          />
          <Button type="submit" variant="outline" className="w-full">
            Resend verification email
          </Button>
          {resendNotice ? <p className="text-xs text-slate-600">{resendNotice}</p> : null}
        </form>
      ) : null}
    </Card>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<Card className="p-8 text-sm text-slate-600">Loading...</Card>}>
      <VerifyEmailContent />
    </Suspense>
  );
}
