import { Routes, Route, Navigate } from "react-router-dom";
import { useEffect } from "react";
import { useAuthStore } from "./store/authStore";
import { ws } from "./services/websocket";

import Layout from "./components/Layout";
import LoginForm from "./components/auth/LoginForm";
import RegisterForm from "./components/auth/RegisterForm";
import PassengerDashboard from "./components/passenger/PassengerDashboard";
import DriverDashboard from "./components/driver/DriverDashboard";
import CoordinatorDashboard from "./components/coordinator/CoordinatorDashboard";
import AdminDashboard from "./components/admin/AdminDashboard";

function RequireAuth({ children, role }: { children: React.ReactNode; role?: string }) {
  const { isAuthenticated, user } = useAuthStore();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (role && user?.role !== role) return <Navigate to={`/${user?.role}`} replace />;
  return <>{children}</>;
}

export default function App() {
  const { isAuthenticated, user, accessToken } = useAuthStore();

  // Re-establish WebSocket on page reload if authenticated
  useEffect(() => {
    if (isAuthenticated && user && accessToken && !ws.isConnected) {
      ws.connect(user.id, accessToken);
    }
    return () => {
      // Don't disconnect on component re-renders
    };
  }, [isAuthenticated, user?.id, accessToken]);

  return (
    <Routes>
      {/* Public */}
      <Route path="/login" element={<LoginForm />} />
      <Route path="/register" element={<RegisterForm />} />

      {/* Protected — role-specific dashboards inside shared Layout */}
      <Route element={<Layout />}>
        <Route
          path="/passenger"
          element={
            <RequireAuth role="passenger">
              <PassengerDashboard />
            </RequireAuth>
          }
        />
        <Route
          path="/driver"
          element={
            <RequireAuth role="driver">
              <DriverDashboard />
            </RequireAuth>
          }
        />
        <Route
          path="/coordinator"
          element={
            <RequireAuth role="coordinator">
              <CoordinatorDashboard />
            </RequireAuth>
          }
        />
        <Route
          path="/admin"
          element={
            <RequireAuth role="admin">
              <AdminDashboard />
            </RequireAuth>
          }
        />
      </Route>

      {/* Default redirect */}
      <Route
        path="/"
        element={
          isAuthenticated && user
            ? <Navigate to={`/${user.role}`} replace />
            : <Navigate to="/login" replace />
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
