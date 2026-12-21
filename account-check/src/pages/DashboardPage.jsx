import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, Mail, Search, UserRound } from 'lucide-react';
import AvailabilityChecker from '../components/dashboard/AvailabilityChecker';

function formatCreatedAt(value) {
  if (!value) return 'Not provided';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unavailable';
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export default function DashboardPage({ user }) {
  return (
    <section className="flex-1 bg-slate-50 py-8 sm:py-10">
      <div className="mx-auto max-w-6xl space-y-6 px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Account Dashboard
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Account details and live username and email availability checks.
            </p>
          </div>

          <a
            href="#availability-checker"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            New Check
          </a>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <section
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6"
            aria-labelledby="account-overview-title"
          >
            <h2 id="account-overview-title" className="text-base font-semibold text-slate-900">
              Account overview
            </h2>
            <dl className="mt-5 space-y-4">
              <div className="flex items-start gap-3">
                <UserRound className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                <div className="min-w-0">
                  <dt className="text-xs font-medium text-slate-500">Full name</dt>
                  <dd className="mt-0.5 break-words text-sm font-medium text-slate-900">
                    {user?.fullName || 'Not provided'}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="mt-0.5 w-4 shrink-0 text-center font-mono text-xs text-slate-400" aria-hidden="true">@</span>
                <div className="min-w-0">
                  <dt className="text-xs font-medium text-slate-500">Username</dt>
                  <dd className="mt-0.5 break-all font-mono text-sm font-medium text-slate-900">
                    {user?.username || 'Not provided'}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                <div className="min-w-0">
                  <dt className="text-xs font-medium text-slate-500">Email</dt>
                  <dd className="mt-0.5 break-all text-sm font-medium text-slate-900">
                    {user?.email || 'Not provided'}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                <div className="min-w-0">
                  <dt className="text-xs font-medium text-slate-500">Account created</dt>
                  <dd className="mt-0.5 text-sm font-medium text-slate-900">
                    {formatCreatedAt(user?.createdAt)}
                  </dd>
                </div>
              </div>
            </dl>
          </section>

          <div className="lg:col-span-2">
            <AvailabilityChecker />
          </div>
        </div>

        <div className="flex justify-end">
          <Link
            to="/system-info"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 transition-colors hover:text-indigo-700"
          >
            View system architecture
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
