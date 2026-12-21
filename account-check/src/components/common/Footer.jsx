import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';

export default function Footer({ user }) {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-indigo-600" />
          <span className="font-medium text-slate-700">AccountCheck</span>
          <span className="text-slate-300">|</span>
          <span>Backend-connected account availability and authentication demonstration.</span>
        </div>
        <div className="flex items-center gap-4">
          {user ? (
            <Link to="/dashboard" className="transition-colors hover:text-slate-900">
              Dashboard
            </Link>
          ) : (
            <Link to="/" className="transition-colors hover:text-slate-900">
              Signup
            </Link>
          )}
          <Link to="/system-info" className="transition-colors hover:text-slate-900">
            System Info
          </Link>
          {!user && (
            <Link to="/login" className="transition-colors hover:text-slate-900">
              Sign in
            </Link>
          )}
        </div>
      </div>
    </footer>
  );
}
