import { Navigate } from 'react-router-dom';
import LoadingSpinner from './LoadingSpinner';

export default function ProtectedRoute({ user, isLoading, children }) {
  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center" role="status" aria-label="Restoring session">
        <LoadingSpinner className="h-6 w-6 text-indigo-600" />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return children;
}
