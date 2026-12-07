'use client';

// Login page for both roles. After login the user is sent to the home page for their role.
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { FullPageLoader } from '@/components/auth/RoleGuard';
import { BrandMark } from '@/components/layout/AppShell';
import { Alert, Button, Card, CardContent, FieldError, Input, Label } from '@/components/ui';
import { errorMessage, fieldErrors } from '@/lib/api';
import { homeFor, useAuth } from '@/lib/auth';

type Fields = { email: string; password: string };
type FieldErrors = Partial<Record<keyof Fields, string>>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Checks the form before sending it, so obvious mistakes do not need a round trip. */
function validateFields({ email, password }: Fields): FieldErrors {
  const errors: FieldErrors = {};
  if (!email.trim()) errors.email = 'Email is required';
  else if (!EMAIL_PATTERN.test(email.trim())) errors.email = 'Enter a valid email address';
  if (!password) errors.password = 'Password is required';
  return errors;
}

/** Email and password form with field checks and readable server errors. */
export default function LoginPage() {
  const router = useRouter();
  const { user, status, login } = useAuth();
  const [fields, setFields] = useState<Fields>({ email: '', password: '' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Someone who is already logged in does not need this page.
  useEffect(() => {
    if (status === 'authenticated' && user) router.replace(homeFor(user.role));
  }, [status, user, router]);

  function update(name: keyof Fields, value: string) {
    setFields((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    const found = validateFields(fields);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    try {
      const loggedIn = await login(fields.email.trim(), fields.password);
      router.replace(homeFor(loggedIn.role));
    } catch (error) {
      setErrors(fieldErrors(error));
      setFormError(errorMessage(error));
      setSubmitting(false);
    }
  }

  if (status !== 'anonymous') return <FullPageLoader />;

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-b from-slate-50 to-indigo-50/60 px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <BrandMark className="size-11 rounded-lg text-sm" />
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-slate-900">Sign in</h1>
          <p className="mt-1 text-sm text-slate-500">Exam Duties Allocation System</p>
        </div>

        <Card className="shadow-md">
          <CardContent className="p-6">
            {/* noValidate: show our own field messages instead of the browser's pop-ups. */}
            <form onSubmit={handleSubmit} noValidate className="space-y-5">
              {formError && <Alert tone="error">{formError}</Alert>}

              <div>
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  autoFocus
                  placeholder="name@examduties.local"
                  value={fields.email}
                  onChange={(e) => update('email', e.target.value)}
                  invalid={!!errors.email}
                  aria-describedby={errors.email ? 'email-error' : undefined}
                />
                <FieldError id="email-error">{errors.email}</FieldError>
              </div>

              <div>
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Input
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={fields.password}
                    onChange={(e) => update('password', e.target.value)}
                    invalid={!!errors.password}
                    aria-describedby={errors.password ? 'password-error' : undefined}
                    className="pr-16"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((shown) => !shown)}
                    className="absolute inset-y-0 right-0 px-3 text-xs font-medium text-slate-500 hover:text-slate-800"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
                <FieldError id="password-error">{errors.password}</FieldError>
              </div>

              <Button type="submit" className="w-full" loading={submitting}>
                {submitting ? 'Signing in…' : 'Sign in'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <p className="mt-6 text-center text-xs text-slate-500">
          Staff accounts are created by the exam coordinator.
        </p>
      </div>
    </main>
  );
}
