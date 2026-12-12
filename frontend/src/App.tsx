import { Navigate, Route, Routes } from 'react-router-dom';
import { AdminRoute } from './components/AdminRoute';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { AdminEventsPage } from './pages/AdminEventsPage';
import { EventsDashboardPage } from './pages/EventsDashboardPage';
import { LoginPage } from './pages/LoginPage';
import { MyBookingsPage } from './pages/MyBookingsPage';
import { RegisterPage } from './pages/RegisterPage';

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<></>} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route
            path="/events"
            element={<ProtectedRoute><EventsDashboardPage /></ProtectedRoute>}
          />
          <Route
            path="/bookings"
            element={<ProtectedRoute><MyBookingsPage /></ProtectedRoute>}
          />
          <Route path="/admin" element={<AdminRoute><AdminEventsPage /></AdminRoute>} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
