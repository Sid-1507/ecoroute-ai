import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { BarChart3, LogOut, Map as MapIcon, Radio, Route as RouteIcon, Truck } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

const ROLE_STYLES = {
  admin: 'bg-slate-900 text-white border-slate-900',
  dispatcher: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  driver: 'bg-slate-100 text-slate-600 border-slate-200',
} as const;

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-widest transition-colors ${
      isActive
        ? 'bg-slate-900 text-white'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  return (
    <div
      className="h-screen w-screen flex flex-col overflow-hidden bg-slate-50 text-slate-900"
      style={{ fontFamily: "'Outfit', sans-serif" }}
    >
      <header className="h-14 shrink-0 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between z-30">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 bg-slate-900 rounded-md text-white">
              <RouteIcon className="w-4 h-4" strokeWidth={2.5} />
            </div>
            <span className="font-bold text-base tracking-tight text-slate-900">EcoRoute AI</span>
          </div>

          <nav className="flex items-center gap-1.5">
            <NavLink to="/" end className={navLinkClass}>
              <MapIcon className="w-3.5 h-3.5" />
              Planner
            </NavLink>
            <NavLink to="/fleet" className={navLinkClass}>
              <Truck className="w-3.5 h-3.5" />
              Fleet
            </NavLink>
            <NavLink to="/analytics" className={navLinkClass}>
              <BarChart3 className="w-3.5 h-3.5" />
              Analytics
            </NavLink>
            <NavLink to="/live" className={navLinkClass}>
              <Radio className="w-3.5 h-3.5" />
              Live
            </NavLink>
          </nav>
        </div>

        {user && (
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2">
              <span className="text-sm font-semibold text-slate-800">{user.name}</span>
              <span
                className={`text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full border ${ROLE_STYLES[user.role]}`}
                style={{ fontFamily: "'JetBrains Mono', monospace" }}
              >
                {user.role}
              </span>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold uppercase tracking-widest text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        )}
      </header>

      <div className="flex-1 min-h-0 overflow-hidden">
        <Outlet />
      </div>
    </div>
  );
}