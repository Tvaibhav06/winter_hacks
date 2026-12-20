/**
 * Blanket Run - Sign In / Sign Up / Email Verification Page
 * Cognito email/password authentication flow via AWS Amplify JS v6.
 */

import React from 'react';
import { Alert, Button, Card, TextField } from '@aws-amplify/ui-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { getDefaultRouteForRole, useAuth } from '../contexts/AuthContext';

type AuthMode = 'signin' | 'signup' | 'confirm';

export default function SignInPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    isAuthenticated,
    isLoading: authLoading,
    profile,
    sessionExpiredMessage,
    clearSessionExpiredMessage,
    login,
    register,
    verifyEmail,
    resendCode,
  } = useAuth();

  const [mode, setMode] = React.useState<AuthMode>('signin');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [name, setName] = React.useState('');
  const [code, setCode] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [info, setInfo] = React.useState<string | null>(null);

  const from = (location.state as { from?: string } | null)?.from;

  React.useEffect(() => {
    if (!authLoading && isAuthenticated) {
      const target = from && !from.startsWith('/signin') ? from : getDefaultRouteForRole(profile?.role);
      navigate(target, { replace: true });
    }
  }, [authLoading, isAuthenticated, profile, from, navigate]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    clearSessionExpiredMessage();
    setSubmitting(true);
    try {
      const result = await login(email, password);
      if (result.nextStep === 'CONFIRM_SIGN_UP') {
        setMode('confirm');
        setInfo('Please enter the verification code sent to your email.');
      } else if (result.nextStep !== 'DONE') {
        setInfo(`Additional sign-in step required: ${result.nextStep}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    clearSessionExpiredMessage();
    setSubmitting(true);
    try {
      const result = await register(email, password, name);
      if (result.nextStep === 'CONFIRM_SIGN_UP') {
        setMode('confirm');
        setInfo('Account created. Enter the verification code sent to your email.');
      } else {
        setMode('signin');
        setInfo('Account created. You can now sign in.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign up failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      await verifyEmail(email, code);
      setMode('signin');
      setCode('');
      setInfo('Email verified! Please sign in with your password.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    setError(null);
    setInfo(null);
    try {
      await resendCode(email);
      setInfo('A new verification code was sent to your email.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend verification code');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-4">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-primary-600">Blanket Run</h1>
          <p className="text-sm text-gray-600 mt-1">Volunteer & Relief Coordination</p>
        </div>

        <Card variation="outlined" padding="0" className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 flex gap-4">
            <button
              type="button"
              onClick={() => { setMode('signin'); setError(null); }}
              className={`text-sm font-semibold pb-1 border-b-2 ${mode === 'signin' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500'
                }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setMode('signup'); setError(null); }}
              className={`text-sm font-semibold pb-1 border-b-2 ${mode === 'signup' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500'
                }`}
            >
              Create Account
            </button>
          </div>

          <div className="p-6 space-y-4">
            {sessionExpiredMessage && (
              <Alert variation="warning">{sessionExpiredMessage}</Alert>
            )}
            {error && <Alert variation="error">{error}</Alert>}
            {info && <Alert variation="info">{info}</Alert>}

            {mode === 'signin' && (
              <form onSubmit={(e) => void handleSignIn(e)} className="space-y-4">
                <TextField
                  label="Email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  isRequired
                  autoComplete="email"
                />
                <TextField
                  label="Password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  isRequired
                  autoComplete="current-password"
                />
                <Button
                  type="submit"
                  variation="primary"
                  isFullWidth
                  isLoading={submitting}
                  loadingText="Signing in..."
                >
                  Sign In
                </Button>
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => { setMode('confirm'); setError(null); }}
                    className="text-xs text-primary-600 underline"
                  >
                    Have a verification code? Confirm email
                  </button>
                </div>
              </form>
            )}

            {mode === 'signup' && (
              <form onSubmit={(e) => void handleSignUp(e)} className="space-y-4">
                <TextField
                  label="Full Name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full name"
                  isRequired
                  autoComplete="name"
                />
                <TextField
                  label="Email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  isRequired
                  autoComplete="email"
                />
                <TextField
                  label="Password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  isRequired
                  autoComplete="new-password"
                />
                <Button
                  type="submit"
                  variation="primary"
                  isFullWidth
                  isLoading={submitting}
                  loadingText="Creating account..."
                >
                  Create Account
                </Button>
              </form>
            )}

            {mode === 'confirm' && (
              <form onSubmit={(e) => void handleConfirm(e)} className="space-y-4">
                <TextField
                  label="Email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  isRequired
                />
                <TextField
                  label="Verification Code"
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="6-digit verification code"
                  isRequired
                />
                <Button
                  type="submit"
                  variation="primary"
                  isFullWidth
                  isLoading={submitting}
                  loadingText="Verifying..."
                >
                  Verify Email
                </Button>
                <div className="flex justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => void handleResend()}
                    className="text-primary-600 underline"
                    disabled={!email}
                  >
                    Resend verification code
                  </button>
                  <button
                    type="button"
                    onClick={() => { setMode('signin'); setError(null); }}
                    className="text-gray-600 underline"
                  >
                    Back to Sign In
                  </button>
                </div>
              </form>
            )}
          </div>
        </Card>

        <Card variation="outlined" className="bg-blue-50 border-blue-200 p-4 rounded-lg border text-sm text-gray-700 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-gray-900">Demo Quick Start</span>
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setEmail('volunteer1@blanket-run.demo');
                setPassword('12345678');
                setError(null);
              }}
              className="text-xs font-medium text-primary-700 underline hover:text-primary-800"
            >
              Fill Demo Credentials
            </button>
          </div>
          <p className="text-xs text-gray-600">
            Demo volunteer email: <code className="bg-white px-1.5 py-0.5 rounded border">volunteer1@blanket-run.demo</code>{' '}
            &middot; Password: <code className="bg-white px-1.5 py-0.5 rounded border">12345678</code>
          </p>
          <p className="text-xs text-gray-600">
            New evaluator? Switch to <strong>Create Account</strong>, register with any email you can access, and confirm the 6-digit verification code sent by Cognito — your <code>VOLUNTEER</code> profile is created automatically on first sign-in.
          </p>
        </Card>
      </div>
    </div>
  );
}
