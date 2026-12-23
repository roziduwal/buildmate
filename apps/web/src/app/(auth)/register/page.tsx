'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Eye, EyeOff } from 'lucide-react';
import { Button, Card } from '@buildmate/ui';
import { ApiClientError, apiRequest } from '@/lib/api-client';

type CustomerType = 'INDIVIDUAL' | 'BUSINESS' | 'CONTRACTOR' | 'PROFESSIONAL_BUYER';

type RegisterFieldErrors = {
  fullName?: string;
  email?: string;
  phone?: string;
  companyName?: string;
  panVatNumber?: string;
  password?: string;
  confirmPassword?: string;
};

export default function RegisterPage() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [customerType, setCustomerType] = useState<CustomerType>('INDIVIDUAL');
  const [companyName, setCompanyName] = useState('');
  const [panVatNumber, setPanVatNumber] = useState('');
  const [fieldErrors, setFieldErrors] = useState<RegisterFieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const needsBusiness = customerType !== 'INDIVIDUAL';

  function clearField(field: keyof RegisterFieldErrors) {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  }

  function validate(): RegisterFieldErrors {
    const next: RegisterFieldErrors = {};

    if (!fullName.trim()) {
      next.fullName = 'Full name is required.';
    } else if (fullName.trim().length < 2) {
      next.fullName = 'Full name must be at least 2 characters.';
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      next.email = 'Email address is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      next.email = 'Please enter a valid email address.';
    }

    const trimmedPhone = phone.trim();
    if (trimmedPhone) {
      const normalized = trimmedPhone.replace(/[\s()-]+/g, '');
      if (!/^\+?\d{7,15}$/.test(normalized)) {
        next.phone = 'Enter a valid phone number (7–15 digits, e.g., +977 98XXXXXXXX).';
      }
    }

    if (needsBusiness && companyName.trim() && companyName.trim().length < 2) {
      next.companyName = 'Company name must be at least 2 characters.';
    }

    if (needsBusiness && panVatNumber.trim() && panVatNumber.trim().length < 4) {
      next.panVatNumber = 'PAN / VAT number must be at least 4 characters.';
    }

    if (!password) {
      next.password = 'Password is required.';
    } else if (password.length < 10) {
      next.password = 'Password must be at least 10 characters long.';
    } else if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
      next.password = 'Password must include uppercase, lowercase, and a number.';
    }

    if (!confirmPassword) {
      next.confirmPassword = 'Please confirm your password.';
    } else if (confirmPassword !== password) {
      next.confirmPassword = 'Passwords do not match.';
    }

    return next;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const nextErrors = validate();
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const normalizedPhone = phone.trim().replace(/[\s()-]+/g, '');
      const response = await apiRequest<{ userId: string; message: string }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          ...(normalizedPhone ? { phone: normalizedPhone } : {}),
          password,
          customerType,
          ...(needsBusiness && companyName.trim() ? { companyName: companyName.trim() } : {}),
          ...(needsBusiness && panVatNumber.trim() ? { panVatNumber: panVatNumber.trim() } : {}),
        }),
      });
      setSuccessMessage(response.data.message);
    } catch (err) {
      if (err instanceof ApiClientError && err.details?.length) {
        const mapped: RegisterFieldErrors = {};
        for (const d of err.details) {
          if (d.field && d.field in {
            fullName: true,
            email: true,
            phone: true,
            companyName: true,
            panVatNumber: true,
            password: true,
          }) {
            mapped[d.field as keyof RegisterFieldErrors] = d.message;
          }
        }
        setFieldErrors(mapped);
        setError(err.details.map((d) => d.message).join(' '));
      } else {
        setError(
          err instanceof ApiClientError ? err.message : 'Unable to register. Please try again.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  const inputClass = (hasError?: boolean) =>
    `mt-1 block h-10 w-full rounded-lg border px-3 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
      hasError
        ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20'
        : 'border-slate-300 focus:border-amber-500 focus:ring-amber-500/30'
    }`;

  return (
    <Card className="p-8">
      <h2 className="text-2xl font-bold text-slate-900">Create account</h2>
      <p className="mt-1 text-sm text-slate-600">
        Start buying or submit a seller/supplier application after verification.
      </p>

      {successMessage ? (
        <div
          role="status"
          className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"
        >
          <p className="font-medium">Registration successful</p>
          <p className="mt-1">{successMessage}</p>
          <Link href="/login" className="mt-3 inline-block font-medium text-emerald-900 underline">
            Go to sign in
          </Link>
        </div>
      ) : (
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
            <label htmlFor="customerType" className="block text-sm font-medium text-slate-700">
              Account type <span className="text-red-600" aria-hidden="true">*</span>
            </label>
            <select
              id="customerType"
              value={customerType}
              onChange={(e) => setCustomerType(e.target.value as CustomerType)}
              className="mt-1 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
            >
              <option value="INDIVIDUAL">Individual Customer / Homeowner</option>
              <option value="CONTRACTOR">Contractor / Builder</option>
              <option value="BUSINESS">Business Customer</option>
              <option value="PROFESSIONAL_BUYER">Professional Buyer</option>
            </select>
          </div>

          <div>
            <label htmlFor="fullName" className="block text-sm font-medium text-slate-700">
              Full name <span className="text-red-600" aria-hidden="true">*</span>
            </label>
            <input
              id="fullName"
              required
              placeholder="e.g., Ramesh Shrestha"
              aria-invalid={Boolean(fieldErrors.fullName)}
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                clearField('fullName');
              }}
              className={inputClass(Boolean(fieldErrors.fullName))}
            />
            {fieldErrors.fullName ? (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.fullName}</p>
            ) : null}
          </div>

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
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                clearField('email');
              }}
              className={inputClass(Boolean(fieldErrors.email))}
            />
            {fieldErrors.email ? (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.email}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="phone" className="block text-sm font-medium text-slate-700">
              Phone number (optional)
            </label>
            <input
              id="phone"
              type="tel"
              placeholder="+977 98XXXXXXXX"
              aria-invalid={Boolean(fieldErrors.phone)}
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                clearField('phone');
              }}
              className={inputClass(Boolean(fieldErrors.phone))}
            />
            {fieldErrors.phone ? (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.phone}</p>
            ) : (
              <p className="mt-1 text-xs text-slate-500">Spaces and hyphens are supported.</p>
            )}
          </div>

          {needsBusiness ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="companyName" className="block text-sm font-medium text-slate-700">
                  Company name
                </label>
                <input
                  id="companyName"
                  placeholder="e.g., Shrestha Builders"
                  aria-invalid={Boolean(fieldErrors.companyName)}
                  value={companyName}
                  onChange={(e) => {
                    setCompanyName(e.target.value);
                    clearField('companyName');
                  }}
                  className={inputClass(Boolean(fieldErrors.companyName))}
                />
                {fieldErrors.companyName ? (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.companyName}</p>
                ) : null}
              </div>
              <div>
                <label htmlFor="panVatNumber" className="block text-sm font-medium text-slate-700">
                  PAN / VAT No.
                </label>
                <input
                  id="panVatNumber"
                  placeholder="e.g., 123456789"
                  aria-invalid={Boolean(fieldErrors.panVatNumber)}
                  value={panVatNumber}
                  onChange={(e) => {
                    setPanVatNumber(e.target.value);
                    clearField('panVatNumber');
                  }}
                  className={inputClass(Boolean(fieldErrors.panVatNumber))}
                />
                {fieldErrors.panVatNumber ? (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.panVatNumber}</p>
                ) : null}
              </div>
            </div>
          ) : null}

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-slate-700">
              Password <span className="text-red-600" aria-hidden="true">*</span>
            </label>
            <div className="relative mt-1">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={10}
                autoComplete="new-password"
                placeholder="Create a strong password"
                aria-invalid={Boolean(fieldErrors.password)}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  clearField('password');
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
              <p className="mt-1 text-xs text-red-600">{fieldErrors.password}</p>
            ) : (
              <p className="mt-1 text-xs text-slate-500">
                Minimum 10 characters with uppercase, lowercase, and a number.
              </p>
            )}
          </div>

          <div>
            <label htmlFor="confirmPassword" className="block text-sm font-medium text-slate-700">
              Confirm password <span className="text-red-600" aria-hidden="true">*</span>
            </label>
            <div className="relative mt-1">
              <input
                id="confirmPassword"
                type={showConfirmPassword ? 'text' : 'password'}
                required
                minLength={10}
                autoComplete="new-password"
                placeholder="Re-enter your password"
                aria-invalid={Boolean(fieldErrors.confirmPassword)}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  clearField('confirmPassword');
                }}
                className={`block h-10 w-full rounded-lg border pl-3 pr-10 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                  fieldErrors.confirmPassword
                    ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20'
                    : 'border-slate-300 focus:border-amber-500 focus:ring-amber-500/30'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                aria-pressed={showConfirmPassword}
                className="absolute inset-y-0 right-0 inline-flex w-10 items-center justify-center rounded-r-lg text-slate-500 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                {showConfirmPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
            {fieldErrors.confirmPassword ? (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.confirmPassword}</p>
            ) : null}
          </div>

          <Button type="submit" disabled={submitting} className="w-full">
            {submitting ? 'Creating account...' : 'Create account'}
          </Button>
        </form>
      )}

      <p className="mt-6 text-center text-sm text-slate-600">
        Already have an account?{' '}
        <Link href="/login" className="font-medium text-amber-700 hover:underline">
          Sign in
        </Link>
      </p>
    </Card>
  );
}
