import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from '../components/common/ProtectedRoute';
import SignupPage from '../pages/SignupPage';
import LoginPage from '../pages/LoginPage';
import DashboardPage from '../pages/DashboardPage';
import SystemInfoPage from '../pages/SystemInfoPage';

export default function AppRoutes({ user, isRestoringSession, onAuthSuccess }) {
  return (
    <Routes>
      <Route
        path="/"
        element={user ? <Navigate to="/dashboard" replace /> : <SignupPage />}
      />
      <Route
        path="/login"
        element={user ? <Navigate to="/dashboard" replace /> : <LoginPage onAuthSuccess={onAuthSuccess} />}
      />
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute user={user} isLoading={isRestoringSession}>
            <DashboardPage user={user} />
          </ProtectedRoute>
        }
      />
      <Route path="/system-info" element={<SystemInfoPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
