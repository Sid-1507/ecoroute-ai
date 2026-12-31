import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AppShell } from './components/AppShell';
import { LoginPage } from './pages/LoginPage';
import PlannerPage from './pages/PlannerPage';
import LiveMonitorPage from './pages/LiveMonitorPage';

function FleetPlaceholder() {
  return (
    <div className="h-full w-full bg-slate-50 flex items-center justify-center p-8 text-center">
      <div className="max-w-md bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900 mb-1">Fleet Management</h2>
        <p className="text-sm text-slate-500">
          Next step (Phase 3B): live PostgreSQL Vehicle CRUD table and modals.
        </p>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route element={<ProtectedRoute />}>
            <Route element={<AppShell />}>
              <Route path="/" element={<PlannerPage />} />
              <Route path="/fleet" element={<FleetPlaceholder />} />
              <Route path="/live" element={<LiveMonitorPage />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}