import { useState } from 'react';
import { Info } from 'lucide-react';
import UsernameChecker from '../signup/UsernameChecker';
import EmailChecker from '../signup/EmailChecker';
import useAvailabilityCheck from '../../hooks/useAvailabilityCheck';
import {
  checkEmailAvailability,
  checkUsernameAvailability,
} from '../../services/api';
import { EMAIL_MESSAGES, USERNAME_MESSAGES } from '../../utils/constants';
import { validateEmail, validateUsername } from '../../utils/validators';

export default function AvailabilityChecker() {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');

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

  return (
    <section
      id="availability-checker"
      className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6"
      aria-labelledby="availability-checker-title"
    >
      <div>
        <h2 id="availability-checker-title" className="text-base font-semibold text-slate-900">
          Check availability
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">
          Check a username or email against the account service. Availability does not reserve an identifier; registration is ultimately protected by database uniqueness constraints.
        </p>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
        <UsernameChecker
          value={username}
          onChange={setUsername}
          status={usernameCheck.status}
          message={usernameCheck.message}
          onRetry={usernameCheck.retry}
        />
        <EmailChecker
          value={email}
          onChange={setEmail}
          status={emailCheck.status}
          message={emailCheck.message}
          onRetry={emailCheck.retry}
        />
      </div>

      <div className="mt-5 flex items-start gap-2 rounded-lg border border-indigo-100 bg-indigo-50/70 px-3 py-2.5 text-xs text-indigo-800">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600" aria-hidden="true" />
        <p>Results can change before registration. The database makes the final uniqueness decision.</p>
      </div>
    </section>
  );
}
