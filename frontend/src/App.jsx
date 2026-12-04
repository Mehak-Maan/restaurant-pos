import { useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { api } from './api';
import AdminPage from './pages/admin/AdminPage.jsx';
import LoginPage from './pages/pos/LoginPage.jsx';
import PosPage from './pages/pos/PosPage.jsx';

const POS_ALLOWED_ROLES = ['admin', 'cashier'];

function ProtectedPosRoute({ user, authChecking, onLogout }) {
  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100 text-gray-600 font-medium">
        Checking session...
      </div>
    );
  }

  if (!user || !api.getAuthToken()) {
    return <Navigate to="/login" replace />;
  }

  if (!POS_ALLOWED_ROLES.includes(user.role)) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-100 p-4 text-center space-y-3">
        <p className="text-lg font-bold text-gray-900">Access Denied</p>
        <p className="text-sm text-gray-600">
          Your role ({user.role}) does not have access to the cashier screen.
        </p>
        <button
          type="button"
          onClick={onLogout}
          className="h-10 px-4 rounded-xl bg-gray-900 text-white text-sm font-bold cursor-pointer"
        >
          Back to Login
        </button>
      </div>
    );
  }

  return <PosPage user={user} onLogout={onLogout} />;
}

function ProtectedAdminRoute({ user, authChecking, onLogout }) {
  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100 text-gray-600 font-medium">
        Checking session...
      </div>
    );
  }

  if (!user || !api.getAuthToken()) {
    return <Navigate to="/login" replace />;
  }

  if (user.role !== 'admin') {
    return <Navigate to="/pos" replace />;
  }

  return <AdminPage user={user} onLogout={onLogout} />;
}

export default function App() {
  const navigate = useNavigate();
  const [user, setUser] = useState(() => api.getAuthUser());
  const [authChecking, setAuthChecking] = useState(() => Boolean(api.getAuthToken()));

  const handleLogout = useCallback(() => {
    api.logout();
    setUser(null);
    navigate('/login', { replace: true });
  }, [navigate]);

  useEffect(() => {
    const unsubscribe = api.onUnauthorized(() => {
      setUser(null);
      navigate('/login', { replace: true });
    });
    return unsubscribe;
  }, [navigate]);

  useEffect(() => {
    const token = api.getAuthToken();
    if (!token) {
      setAuthChecking(false);
      return;
    }

    let active = true;
    api
      .getMe()
      .then((me) => {
        if (active) setUser(me);
      })
      .catch(() => {
        if (active) {
          api.logout();
          setUser(null);
        }
      })
      .finally(() => {
        if (active) setAuthChecking(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const homeRoute = user?.role === 'admin' ? '/admin' : '/pos';

  return (
    <Routes>
      <Route path="/" element={<Navigate to={homeRoute} replace />} />
      <Route
        path="/login"
        element={
          user && api.getAuthToken() ? (
            <Navigate to={homeRoute} replace />
          ) : (
            <LoginPage onLoginSuccess={setUser} />
          )
        }
      />
      <Route
        path="/pos/*"
        element={
          <ProtectedPosRoute
            user={user}
            authChecking={authChecking}
            onLogout={handleLogout}
          />
        }
      />
      <Route
        path="/admin/*"
        element={
          <ProtectedAdminRoute
            user={user}
            authChecking={authChecking}
            onLogout={handleLogout}
          />
        }
      />
    </Routes>
  );
}
