import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AppShell } from './components/AppShell';
import { LoginPage } from './pages/LoginPage';
import PlannerPage from './pages/PlannerPage';
import FleetPage from './pages/FleetPage';
import AnalyticsPage from './pages/AnalyticsPage';
import LiveMonitorPage from './pages/LiveMonitorPage';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route element={<ProtectedRoute />}>
            <Route element={<AppShell />}>
              <Route path="/" element={<PlannerPage />} />
              <Route path="/fleet" element={<FleetPage />} />
              <Route path="/analytics" element={<AnalyticsPage />} />
              <Route path="/live" element={<LiveMonitorPage />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}