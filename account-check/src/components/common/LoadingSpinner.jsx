import { Loader2 } from 'lucide-react';

export default function LoadingSpinner({ className = 'w-4 h-4 text-indigo-600' }) {
  return (
    <Loader2
      className={`animate-spin ${className}`}
      aria-hidden="true"
    />
  );
}
