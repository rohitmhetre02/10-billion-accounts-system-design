import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Info, ShieldCheck, User } from 'lucide-react';
import toast from 'react-hot-toast';
import InputField from '../components/common/InputField';
import ErrorMessage from '../components/common/ErrorMessage';
import LoadingSpinner from '../components/common/LoadingSpinner';
import PasswordInput from '../components/signup/PasswordInput';
import { getCurrentSession, loginUser } from '../services/api';
import { utf8ByteLength } from '../utils/validators';

export default function LoginPage({ onAuthSuccess }) {
  const navigate = useNavigate();
  const location = useLocation();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (location.state?.registrationSuccess) {
      toast.success('Account created. Sign in with your new credentials.');
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.pathname, location.state, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!identifier.trim() || !password) {
      setError('Please enter your email or username and password.');
      return;
    }
    if (utf8ByteLength(password) > 72) {
      setError('Password must be no more than 72 UTF-8 bytes.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await loginUser({ identifier, password });
      if (!response.success) {
        setError(response.message || 'Invalid credentials.');
        toast.error(response.message || 'Sign in failed.');
        return;
      }

      // Login sets an HttpOnly cookie. Confirm the session through /auth/me;
      // JavaScript never reads or stores the JWT.
      const authenticatedUser = await getCurrentSession();
      if (!authenticatedUser) {
        throw new Error('Login completed but the server session could not be restored.');
      }
      toast.success(`Welcome back, ${authenticatedUser.username}!`);
      if (onAuthSuccess) {
        onAuthSuccess(authenticatedUser);
      }
      navigate('/dashboard');
    } catch (requestError) {
      const message = requestError.message || 'Unable to sign in right now. Please try again.';
      setError(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="subtle-grid flex flex-1 items-center justify-center px-4 py-12 sm:px-6">
      <div className="w-full max-w-md">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-elevated sm:p-8">
          <div className="mb-6 text-center">
            <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              Sign in to AccountCheck
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Sign in to your AccountCheck account.
            </p>
          </div>

          <div className="mb-5 flex items-start gap-2 rounded-lg border border-indigo-100 bg-indigo-50/70 px-3 py-2.5 text-xs text-indigo-800">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600" />
            <span>
              Your session is held in a secure HttpOnly cookie. AccountCheck does
              not store your password or session token in browser storage.
            </span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {error && <ErrorMessage message={error} />}

            <InputField
              id="login-identifier"
              name="identifier"
              label="Email or username"
              value={identifier}
              onChange={(e) => {
                setIdentifier(e.target.value);
                if (error) setError('');
              }}
              placeholder="Enter email or username"
              autoComplete="username"
              disabled={isSubmitting}
              required
              leftIcon={User}
            />

            <PasswordInput
              id="login-password"
              name="password"
              label="Password"
              value={password}
              onChange={(val) => {
                setPassword(val);
                if (error) setError('');
              }}
              placeholder="Enter your password"
              autoComplete="current-password"
              disabled={isSubmitting}
              required
            />

            <button
              type="submit"
              disabled={isSubmitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-500/20 disabled:cursor-not-allowed disabled:bg-indigo-300"
            >
              {isSubmitting ? (
                <>
                  <LoadingSpinner className="h-4 w-4 text-white" />
                  Signing in...
                </>
              ) : (
                <>
                  Sign In
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-5 border-t border-slate-100 pt-4 text-center">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-indigo-600"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Signup
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
