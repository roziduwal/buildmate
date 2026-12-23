'use client';

import { Suspense, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import type { AuthTokenResponse } from '@buildmate/shared-types';
import { Button, Card } from '@buildmate/ui';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-client';
import { getDefaultPortalRoute } from '@/lib/role-routing';

type LoginFieldErrors = {
  email?: string;
  password?: string;
};

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawNext = searchParams.get('next');
  const safeNext =
    rawNext && rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : null;
  const { setSession } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<LoginFieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function validate(): LoginFieldErrors {
    const next: LoginFieldErrors = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      next.email = 'Email address is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      next.email = 'Please enter a valid email address.';
    }
    if (!password) {
      next.password = 'Password is required.';
    }
    return next;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const nextErrors = validate();
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const response = await apiRequest<AuthTokenResponse>('/auth/login', {
        method: 'POST',
        credentials: 'include',
        body: JSON.stringify({ email: email.trim(), password }),
      });
      setSession(response.data);
      router.push(safeNext ?? getDefaultPortalRoute(response.data.user));
    } catch (err) {
      if (err instanceof ApiClientError && err.details?.length) {
        const mapped: LoginFieldErrors = {};
        for (const d of err.details) {
          if (d.field === 'email') mapped.email = d.message;
          if (d.field === 'password') mapped.password = d.message;
        }
        setFieldErrors(mapped);
        setError(err.details.map((d) => d.message).join(' '));
      } else {
        setError(
          err instanceof ApiClientError ? err.message : 'Unable to sign in. Please try again.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="p-8">
      <h2 className="text-2xl font-bold text-slate-900">Sign in</h2>
      <p className="mt-1 text-sm text-slate-600">
        Access your BuildMate buyer, seller, or admin workspace.
      </p>

      <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-6 space-y-4">
        {error ? (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
          >
            {error}
          </div>
        ) : null}

        <div>
          <label htmlFor="email" className="block text-sm font-medium text-slate-700">
            Email address <span className="text-red-600" aria-hidden="true">*</span>
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            placeholder="name@company.com"
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
            }}
            className={`mt-1 block h-10 w-full rounded-lg border px-3 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
              fieldErrors.email
                ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20'
                : 'border-slate-300 focus:border-amber-500 focus:ring-amber-500/30'
            }`}
          />
          {fieldErrors.email ? (
            <p id="login-email-error" className="mt-1 text-xs text-red-600">
              {fieldErrors.email}
            </p>
          ) : null}
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="password" className="block text-sm font-medium text-slate-700">
              Password <span className="text-red-600" aria-hidden="true">*</span>
            </label>
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-amber-700 hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative mt-1">
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="current-password"
              placeholder="Enter your password"
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) {
                  setFieldErrors((prev) => ({ ...prev, password: undefined }));
                }
              }}
              className={`block h-10 w-full rounded-lg border pl-3 pr-10 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                fieldErrors.password
                  ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20'
                  : 'border-slate-300 focus:border-amber-500 focus:ring-amber-500/30'
              }`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              className="absolute inset-y-0 right-0 inline-flex w-10 items-center justify-center rounded-r-lg text-slate-500 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {fieldErrors.password ? (
            <p id="login-password-error" className="mt-1 text-xs text-red-600">
              {fieldErrors.password}
            </p>
          ) : null}
        </div>

        <Button type="submit" disabled={submitting} className="w-full">
          {submitting ? 'Signing in...' : 'Sign in'}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-600">
        New to BuildMate?{' '}
        <Link
          href={safeNext === '/seller' ? '/register?role=seller&next=/seller' : '/register'}
          className="font-medium text-amber-700 hover:underline"
        >
          {safeNext === '/seller' ? 'Register as a Seller' : 'Create an account'}
        </Link>
      </p>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<Card className="p-8 text-sm text-slate-600">Loading sign in...</Card>}>
      <LoginFormContent />
    </Suspense>
  );
}
