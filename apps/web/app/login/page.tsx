'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../components/auth-context';

export default function Login() {
  const { login } = useAuth();
  const router = useRouter();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(identifier, password);
      router.push('/');
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : 'Unable to log in');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthForm
      title="Welcome back"
      subtitle="Pick up where you left off."
      onSubmit={submit}
      error={error}
    >
      <label className="block space-y-2">
        <span>Email or Folk ID</span>
        <input
          className="field"
          autoComplete="username"
          placeholder="Email or Folk ID (f@...)"
          value={identifier}
          onChange={(event) => setIdentifier(event.target.value)}
          required
        />
      </label>
      <label className="block space-y-2">
        <span>Password</span>
        <input
          className="field"
          type="password"
          autoComplete="current-password"
          placeholder="Password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
      </label>
      <button className="button-primary" disabled={loading}>
        {loading ? 'Logging in…' : 'Log in'}
      </button>
      <p className="text-center text-sm text-ink/60">
        New here? <Link className="font-bold text-moss" href="/register">Create an account</Link>
      </p>
    </AuthForm>
  );
}

function AuthForm({
  title,
  subtitle,
  error,
  onSubmit,
  children,
}: {
  title: string;
  subtitle: string;
  error: string;
  onSubmit: (event: FormEvent) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-md">
      <div className="card">
        <h1 className="text-3xl font-black">{title}</h1>
        <p className="mt-2 text-ink/60">{subtitle}</p>
        <form onSubmit={onSubmit} className="mt-8 space-y-4">
          {error && (
            <p role="alert" className="rounded-xl bg-coral/10 p-3 text-sm text-coral">
              {error}
            </p>
          )}
          {children}
        </form>
      </div>
    </div>
  );
}
