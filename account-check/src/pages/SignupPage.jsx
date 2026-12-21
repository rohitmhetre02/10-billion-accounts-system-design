import {
  Lock,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import SignupForm from '../components/signup/SignupForm';
import { APP_CONFIG } from '../utils/constants';

const FEATURES = [
  {
    icon: Zap,
    title: 'Fast Availability Checking',
    description:
      'Username and email checks run after you pause typing and show the current API result.',
  },
  {
    icon: ShieldCheck,
    title: 'Duplicate Registration Protection',
    description:
      'Availability is a preview. Database unique constraints make the final registration decision.',
  },
  {
    icon: Lock,
    title: 'Secure Account Creation',
    description:
      'Passwords are validated in the form and hashed by the backend before storage.',
  },
];

export default function SignupPage() {
  return (
    <section className="subtle-grid flex-1 py-10 sm:py-14 lg:py-16">
      <div className="mx-auto grid max-w-6xl grid-cols-1 items-start gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
        {/* LEFT SECTION: Product identity */}
        <div className="lg:col-span-6 lg:pt-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
            <span className="h-1.5 w-1.5 rounded-full bg-indigo-600" />
            Username &amp; Email Availability
          </div>

          <h1 className="mt-5 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            {APP_CONFIG.name}
          </h1>
          <p className="mt-2 text-lg font-medium text-slate-700">
            {APP_CONFIG.tagline}
          </p>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-slate-600">
            {APP_CONFIG.description}
          </p>

          {/* Feature highlights */}
          <div className="mt-8 space-y-4">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <div key={feature.title} className="flex items-start gap-3.5">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-indigo-600 shadow-card">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      {feature.title}
                    </h2>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                      {feature.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

        </div>

        {/* RIGHT SECTION: Signup card */}
        <div className="lg:col-span-6">
          <SignupForm />
        </div>
      </div>
    </section>
  );
}
