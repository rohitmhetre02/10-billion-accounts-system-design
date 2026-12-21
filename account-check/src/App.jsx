import { useEffect, useState } from 'react';
import { BrowserRouter } from 'react-router-dom';
import toast, { Toaster } from 'react-hot-toast';
import Navbar from './components/common/Navbar';
import Footer from './components/common/Footer';
import AppRoutes from './routes/AppRoutes';
import { getCurrentSession, logoutUser } from './services/api';

export default function App() {
  const [user, setUser] = useState(null);
  const [isRestoringSession, setIsRestoringSession] = useState(true);

  useEffect(() => {
    let active = true;
    getCurrentSession()
      .then((sessionUser) => {
        if (active) setUser(sessionUser);
      })
      .catch((error) => {
        if (active) toast.error(error.message || 'Unable to restore your session.');
      })
      .finally(() => {
        if (active) setIsRestoringSession(false);
      });
    return () => { active = false; };
  }, []);

  const handleAuthSuccess = (authenticatedUser) => {
    setUser(authenticatedUser);
  };

  const handleLogout = async () => {
    await logoutUser();
    setUser(null);
  };

  return (
    <BrowserRouter>
      <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
        <Navbar user={user} onLogout={handleLogout} />
        <main className="flex flex-1 flex-col">
          <AppRoutes
            user={user}
            isRestoringSession={isRestoringSession}
            onAuthSuccess={handleAuthSuccess}
          />
        </main>
        <Footer user={user} />
        <Toaster
          position="top-right"
          toastOptions={{
            duration: 3500,
            style: {
              borderRadius: '10px',
              background: '#ffffff',
              color: '#0f172a',
              border: '1px solid #e2e8f0',
              fontSize: '13px',
              boxShadow: '0 8px 24px -8px rgba(15, 23, 42, 0.12)',
            },
          }}
        />
      </div>
    </BrowserRouter>
  );
}
