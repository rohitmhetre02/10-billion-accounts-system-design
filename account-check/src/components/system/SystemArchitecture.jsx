import {
  ArrowRight,
  Database,
  Globe,
  Layers,
  Monitor,
  Server,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { ARCHITECTURE_COMPONENTS } from '../../utils/constants';

const COMPONENT_ICONS = {
  react: Monitor,
  gateway: Globe,
  nodejs: Server,
  redis: Zap,
  cockroachdb: Database,
  replication: Layers,
};

const FLOW_STEPS = [
  { label: 'User', sub: 'React UI' },
  { label: 'Express API', sub: 'HTTP + rate limit' },
  { label: 'Node.js', sub: 'Validation' },
  { label: 'Redis', sub: 'Optional cache' },
  { label: 'CockroachDB', sub: 'UNIQUE constraint' },
];

export default function SystemArchitecture() {
  return (
    <div className="space-y-8">
      {/* Flow Diagram */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Availability and Registration Flow
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Redis is optional; cache misses and failures use indexed CockroachDB lookups.
            </p>
          </div>
          <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-700">
            Illustrative diagram, not live service health
          </span>
        </div>

        <div className="flex flex-col items-stretch gap-3 lg:flex-row lg:items-center lg:justify-between">
          {FLOW_STEPS.map((step, index) => (
            <div key={step.label} className="flex flex-1 items-center gap-3">
              <div className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-center transition-colors hover:border-indigo-200 hover:bg-indigo-50/40">
                <p className="text-sm font-semibold text-slate-900">{step.label}</p>
                <p className="mt-0.5 text-[11px] text-slate-500">{step.sub}</p>
              </div>
              {index < FLOW_STEPS.length - 1 && (
                <ArrowRight
                  className="hidden h-4 w-4 shrink-0 text-slate-400 lg:block"
                  aria-hidden="true"
                />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Component Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {ARCHITECTURE_COMPONENTS.map((comp) => {
          const Icon = COMPONENT_ICONS[comp.id] || Server;
          return (
            <div
              key={comp.id}
              className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-card transition-shadow hover:shadow-md"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                  <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {comp.title}
                  </h3>
                  <p className="text-[11px] font-medium text-indigo-600">
                    {comp.layer}
                  </p>
                </div>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-slate-600">
                {comp.description}
              </p>
              <div className="mt-4 border-t border-slate-100 pt-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Responsibility
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-700">
                  {comp.responsibility}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Authoritative uniqueness note */}
      <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-5">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Why the Database Enforces the Final Unique Constraint
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-700">
              Frontend availability checks improve user experience by providing fast feedback
              before form submission, but they can never guarantee uniqueness on their own.
              Two users may check the same username at the exact same moment and both see
              &ldquo;Available.&rdquo; During actual account registration, the database enforces
              an atomic <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px] text-indigo-700">UNIQUE</code> constraint
              on the normalized username and email columns so only one request succeeds.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
