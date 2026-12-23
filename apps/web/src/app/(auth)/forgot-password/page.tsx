'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Button, Card } from '@buildmate/ui';
import { ApiClientError, apiRequest } from '@/lib/api-client';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setSubmitting(true);
    try {
      const response = await apiRequest<{ message: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setMessage(response.data.message);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to send reset request.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="p-8">
      <h2 className="text-2xl font-bold text-slate-900">Forgot password</h2>
      <p className="mt-1 text-sm text-slate-600">
        Enter your account email to request a password reset link.
      </p>
      <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
        {error ? (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {error}
          </div>
        ) : null}
        {message ? (
          <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
            {message}
          </div>
        ) : null}
        <div>
          <label htmlFor="email" className="block text-sm font-medium text-slate-700">
            Email address
          </label>
          <input
            id="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 block h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
          />
        </div>
        <Button type="submit" disabled={submitting} className="w-full">
          {submitting ? 'Submitting...' : 'Send reset link'}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-600">
        <Link href="/login" className="font-medium text-amber-700 hover:underline">
          Back to sign in
        </Link>
      </p>
    </Card>
  );
}
