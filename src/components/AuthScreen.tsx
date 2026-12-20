import {
  ArrowRight,
  BookOpen,
  Eye,
  EyeOff,
  Loader2,
  Moon,
  Pin,
  Search,
  Sun,
  Tag,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { api, ApiError } from '../api/client';
import type { ThemeMode, User } from '../types';

interface AuthScreenProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onAuthenticated: (token: string, user: User, isDemo: boolean) => void;
}

export function AuthScreen({ theme, onToggleTheme, onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'register' && name.trim().length < 2) {
      setError('Please enter your name (at least 2 characters).');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (mode === 'register' && password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setLoading(true);
    try {
      const response =
        mode === 'register'
          ? await api.register({ name: name.trim(), email: email.trim(), password })
          : await api.login({ email: email.trim(), password });
      onAuthenticated(response.token, response.user, Boolean(response.isDemo));
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Unable to reach the server. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setError(null);
    setDemoLoading(true);
    try {
      const response = await api.demoLogin();
      onAuthenticated(response.token, response.user, true);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Could not open demo workspace. Please try again.',
      );
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f6f7f9] text-slate-900 transition-colors dark:bg-[#0d1117] dark:text-slate-100">
      <div className="mx-auto grid min-h-screen max-w-6xl grid-cols-1 items-stretch lg:grid-cols-12">
        {/* Left column: Form */}
        <div className="flex flex-col justify-between px-6 py-8 sm:px-12 lg:col-span-6 lg:py-10">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
                <BookOpen className="h-4 w-4" />
              </div>
              <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white">
                Quick Notes Tagger
              </span>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-800 dark:bg-[#161b22] dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>

          <div className="mx-auto my-10 w-full max-w-sm">
            <h1 className="text-balance text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
              {mode === 'login' ? 'Welcome back' : 'Create your workspace'}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {mode === 'login'
                ? 'Sign in to access your private notes, custom color tags, and archive.'
                : 'Start organizing your notes with customizable tags, search, and pinning.'}
            </p>

            {/* Segmented mode switch */}
            <div
              className="mt-6 grid grid-cols-2 gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800/80"
              role="tablist"
              aria-label="Authentication mode"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`rounded-md py-2 text-sm font-medium transition-all duration-150 ${
                  mode === 'login'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#161b22] dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`rounded-md py-2 text-sm font-medium transition-all duration-150 ${
                  mode === 'register'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#161b22] dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                >
                  {error}
                </div>
              )}

              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="auth-name"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    Full name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Maya Patel"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-[#161b22] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500"
                    required
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Email address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-[#161b22] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
                    className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pr-10 pl-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-[#161b22] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || demoLoading}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:opacity-60 dark:focus-visible:ring-offset-[#0d1117]"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{mode === 'register' ? 'Creating account...' : 'Signing in...'}</span>
                  </>
                ) : (
                  <>
                    <span>{mode === 'register' ? 'Create Account' : 'Sign In'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              <span className="text-xs text-slate-500 dark:text-slate-400">or</span>
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            </div>

            <button
              type="button"
              onClick={handleDemoLogin}
              disabled={demoLoading || loading}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-60 dark:border-slate-700 dark:bg-[#161b22] dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {demoLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Opening sample workspace...</span>
                </>
              ) : (
                <span>Explore Demo Workspace</span>
              )}
            </button>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-500">
            Quick Notes Tagger · Private notes scoped to your account
          </p>
        </div>

        {/* Right column: Calm workspace showcase */}
        <div className="hidden flex-col justify-between border-l border-slate-200 bg-white p-12 lg:col-span-6 lg:flex dark:border-slate-800 dark:bg-[#11161f]">
          <div className="max-w-md">
            <h2 className="text-balance text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Capture quickly. Find anything by tag in seconds.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              A focused workspace built around customizable color tags, multi-tag filtering, fast full-text search, and calm typography.
            </p>
          </div>

          {/* Crisp preview of note cards */}
          <div className="my-10 space-y-4">
            <div className="rounded-xl border border-slate-200 bg-[#f6f7f9] p-5 dark:border-slate-800 dark:bg-[#0d1117]">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Q1 Product Roadmap & Milestones
                </h3>
                <Pin className="h-4 w-4 shrink-0 fill-blue-600 text-blue-600 dark:fill-blue-400 dark:text-blue-400" />
              </div>
              <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Ship multi-tag intersection filtering across Dashboard and All Notes, finalize keyboard shortcuts, and review dark theme contrast.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-blue-200/80 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700 dark:border-blue-400/25 dark:bg-blue-500/15 dark:text-blue-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                    Work
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-rose-200/80 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 dark:border-rose-400/25 dark:bg-rose-500/15 dark:text-rose-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                    Urgent
                  </span>
                </div>
                <span className="tabular-nums text-[11px] text-slate-500">Updated 2h ago</span>
              </div>
            </div>

            <div className="ml-8 rounded-xl border border-slate-200 bg-[#f6f7f9] p-5 dark:border-slate-800 dark:bg-[#0d1117]">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Weekend Reading List
              </h3>
              <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                1. Designing Data-Intensive Applications — Chapter 5 notes. 2. The Design of Everyday Things — signifiers and affordances.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-purple-200/80 bg-purple-50 px-2 py-0.5 text-[11px] font-medium text-purple-700 dark:border-purple-400/25 dark:bg-purple-500/15 dark:text-purple-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-purple-500" />
                    Reading
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200/80 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-500/15 dark:text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Personal
                  </span>
                </div>
                <span className="tabular-nums text-[11px] text-slate-500">Updated 14h ago</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-6 border-t border-slate-200 pt-6 dark:border-slate-800">
            <div>
              <Tag className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <p className="mt-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                Custom color tags
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Assign multiple tags per note.
              </p>
            </div>
            <div>
              <Search className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <p className="mt-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                Combined search
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Title, body, and tag filters.
              </p>
            </div>
            <div>
              <Pin className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <p className="mt-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                Archive & Trash
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Safe restore and confirmation.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
