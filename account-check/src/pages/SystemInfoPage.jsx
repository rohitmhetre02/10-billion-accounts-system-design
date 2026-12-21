import { Info } from 'lucide-react';
import SystemArchitecture from '../components/system/SystemArchitecture';

export default function SystemInfoPage() {
  return (
    <section className="flex-1 bg-slate-50 py-8 sm:py-12">
      <div className="mx-auto max-w-6xl space-y-6 px-4 sm:px-6 lg:px-8">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-indigo-700">
            Implemented Foundation + Proposed Scale Design
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            AccountCheck System Architecture
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
            The implemented request paths and the additional design work a
            production-scale service would still need.
          </p>
        </div>

        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>
            Availability, registration, login, and session restoration use the
            Express API and CockroachDB. Redis is an optional implemented cache,
            but no real Redis server was connected in the measured development
            setup. Database unique indexes protect registration. This project has
            not been tested at 10-billion-account scale.
          </span>
        </div>

        <SystemArchitecture />
      </div>
    </section>
  );
}
