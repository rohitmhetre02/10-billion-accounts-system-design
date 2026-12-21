import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { User, ArrowRight, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';
import InputField from '../common/InputField';
import ErrorMessage from '../common/ErrorMessage';
import LoadingSpinner from '../common/LoadingSpinner';
import UsernameChecker from './UsernameChecker';
import EmailChecker from './EmailChecker';
import PasswordInput from './PasswordInput';
import PasswordStrength from './PasswordStrength';
import useAvailabilityCheck from '../../hooks/useAvailabilityCheck';
import {
  checkEmailAvailability,
  checkUsernameAvailability,
  registerUser,
} from '../../services/api';
import { EMAIL_MESSAGES, USERNAME_MESSAGES } from '../../utils/constants';
import {
  evaluatePasswordStrength,
  validateEmail,
  validateFullName,
  validatePassword,
  validateUsername,
} from '../../utils/validators';

export default function SignupForm() {
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [formError, setFormError] = useState('');
  const [fullNameError, setFullNameError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const usernameCheck = useAvailabilityCheck({
    value: username,
    validator: validateUsername,
    checker: checkUsernameAvailability,
    messages: USERNAME_MESSAGES,
  });

  const emailCheck = useAvailabilityCheck({
    value: email,
    validator: validateEmail,
    checker: checkEmailAvailability,
    messages: EMAIL_MESSAGES,
  });

  const passwordStrength = evaluatePasswordStrength(password);
  const passwordValidation = validatePassword(password);
  const fullNameIsValid = validateFullName(fullName).valid;
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;
  const passwordMismatch = confirmPassword.length > 0 && password !== confirmPassword;

  const canSubmit =
    !isSubmitting &&
    fullNameIsValid &&
    usernameCheck.isConfirmedAvailable &&
    emailCheck.isConfirmedAvailable &&
    passwordStrength.isValid &&
    passwordsMatch;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setFullNameError('');

    const nameValidation = validateFullName(fullName);
    if (!nameValidation.valid) {
      setFullNameError(nameValidation.message);
      return;
    }

    if (!usernameCheck.isConfirmedAvailable) {
      setFormError('Please wait until username availability is confirmed as available.');
      return;
    }

    if (!emailCheck.isConfirmedAvailable) {
      setFormError('Please wait until email availability is confirmed as available.');
      return;
    }

    if (!passwordValidation.valid) {
      setFormError(passwordValidation.message);
      return;
    }

    if (password !== confirmPassword) {
      setFormError('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await registerUser({
        fullName,
        username,
        email,
        password,
      });

      if (!response.success) {
        setFormError(response.message || 'Registration failed. Please try again.');
        toast.error(response.message || 'Registration failed.');
        if (response.field === 'username') {
          usernameCheck.retry();
        } else if (response.field === 'email') {
          emailCheck.retry();
        }
        return;
      }

      toast.success('Account created. Please sign in.');
      navigate('/login', { state: { registrationSuccess: true } });
    } catch (requestError) {
      const apiError = requestError.response?.data?.error;
      const message = apiError?.message || requestError.message || 'Unable to complete registration.';
      const field = apiError?.details?.[0]?.field;
      setFormError(message);
      toast.error(message);
      if (field === 'username' || apiError?.code === 'USERNAME_TAKEN') {
        usernameCheck.retry();
      } else if (field === 'email' || apiError?.code === 'EMAIL_TAKEN') {
        emailCheck.retry();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-elevated sm:p-8">
        <div className="mb-6">
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Create your account
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Check your details and get started.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {formError && <ErrorMessage message={formError} />}

          <InputField
            id="fullName"
            name="fullName"
            label="Full Name"
            value={fullName}
            onChange={(e) => {
              setFullName(e.target.value);
              if (fullNameError) setFullNameError('');
            }}
            onBlur={() => {
              const validation = validateFullName(fullName);
              setFullNameError(validation.valid ? '' : validation.message);
            }}
            placeholder="Enter your full name"
            maxLength={100}
            autoComplete="name"
            disabled={isSubmitting}
            required
            leftIcon={User}
            error={fullNameError}
          />

          <UsernameChecker
            value={username}
            onChange={(val) => {
              setUsername(val);
              if (formError) setFormError('');
            }}
            status={usernameCheck.status}
            message={usernameCheck.message}
            onRetry={usernameCheck.retry}
            disabled={isSubmitting}
          />

          <EmailChecker
            value={email}
            onChange={(val) => {
              setEmail(val);
              if (formError) setFormError('');
            }}
            status={emailCheck.status}
            message={emailCheck.message}
            onRetry={emailCheck.retry}
            disabled={isSubmitting}
          />

          <div className="space-y-2.5">
            <PasswordInput
              id="password"
              name="password"
              label="Password"
              value={password}
              onChange={(val) => {
                setPassword(val);
                if (formError) setFormError('');
              }}
              placeholder="Create a strong password"
              autoComplete="new-password"
              disabled={isSubmitting}
              required
            />
            {password.length > 0 && <PasswordStrength password={password} />}
          </div>

          <PasswordInput
            id="confirmPassword"
            name="confirmPassword"
            label="Confirm Password"
            value={confirmPassword}
            onChange={(val) => {
              setConfirmPassword(val);
              if (formError) setFormError('');
            }}
            placeholder="Re-enter your password"
            autoComplete="new-password"
            disabled={isSubmitting}
            required
            borderClass={
              passwordMismatch
                ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20'
                : passwordsMatch
                  ? 'border-emerald-400 focus:border-emerald-500 focus:ring-emerald-500/20'
                  : undefined
            }
            error={passwordMismatch ? 'Passwords do not match.' : ''}
            helperContent={
              passwordsMatch ? (
                <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  Passwords match
                </p>
              ) : null
            }
          />

          <button
            type="submit"
            disabled={!canSubmit}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-500/20 disabled:cursor-not-allowed disabled:bg-indigo-300"
          >
            {isSubmitting ? (
              <>
                <LoadingSpinner className="h-4 w-4 text-white" />
                Creating your account...
              </>
            ) : (
              <>
                Create Account
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>

        </form>

        <div className="mt-5 border-t border-slate-100 pt-4 text-center text-sm text-slate-600">
          Already have an account?{' '}
          <Link
            to="/login"
            className="font-semibold text-indigo-600 transition-colors hover:text-indigo-700"
          >
            Sign in
          </Link>
        </div>
      </div>
    </>
  );
}
