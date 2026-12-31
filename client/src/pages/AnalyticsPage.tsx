import { useEffect, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  BarChart3,
  Leaf,
  RefreshCw,
  Route,
  WalletCards,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  fetchAnalyticsSummary,
  fetchHubs,
  type AnalyticsSummary,
  type HubSummary,
} from '../lib/api';

const TIMEFRAMES = [7, 14, 30] as const;

function formatNumber(value: number, maximumFractionDigits = 1) {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits }).format(value);
}

function formatDate(date: string) {
  const parsed = new Date(`${date}T00:00:00Z`);
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  }).format(parsed);
}

function formatCurrency(value: number) {
  return `\u20b9${formatNumber(value, 0)}`;
}

function KpiCard({
  label,
  value,
  context,
  icon,
}: {
  label: string;
  value: string;
  context: string;
  icon: ReactNode;
}) {
  return (
    <div className="min-w-0 border-b border-slate-200 px-4 py-4 lg:border-b-0 lg:border-r lg:last:border-r-0">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500">
          {label}
        </span>
        <span className="text-emerald-600">{icon}</span>
      </div>
      <div
        className="truncate text-2xl font-bold tracking-tight text-slate-900"
        style={{ fontFamily: "'JetBrains Mono', monospace" }}
      >
        {value}
      </div>
      <p className="mt-1 truncate text-xs text-slate-500">{context}</p>
    </div>
  );
}

function AnalyticsSkeleton() {
  return (
    <div className="h-full overflow-y-auto bg-slate-50 p-4 lg:p-6" aria-label="Loading analytics">
      <div className="mb-5 flex items-center justify-between">
        <div className="h-8 w-40 animate-pulse rounded-md bg-slate-200" />
        <div className="h-10 w-64 animate-pulse rounded-lg bg-slate-200" />
      </div>
      <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-slate-200 bg-white lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="border-b border-slate-200 p-5">
            <div className="mb-4 h-3 w-24 animate-pulse rounded bg-slate-200" />
            <div className="h-7 w-28 animate-pulse rounded bg-slate-200" />
            <div className="mt-3 h-3 w-36 animate-pulse rounded bg-slate-100" />
          </div>
        ))}
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        {Array.from({ length: 3 }).map((_, index) => (
          <div
            key={index}
            className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white"
          />
        ))}
      </div>
    </div>
  );
}

export default function AnalyticsPage() {
  const [days, setDays] = useState<(typeof TIMEFRAMES)[number]>(30);
  const [hubId, setHubId] = useState('');
  const [hubs, setHubs] = useState<HubSummary[]>([]);
  const [data, setData] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetchHubs()
      .then((payload) => {
        if (active) setHubs(payload.hubs);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Could not load hubs');
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchAnalyticsSummary({ days, hubId: hubId || undefined })
      .then((payload) => {
        if (active) setData(payload);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Could not load analytics');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [days, hubId]);

  const retry = () => {
    setLoading(true);
    setError('');
    fetchAnalyticsSummary({ days, hubId: hubId || undefined })
      .then(setData)
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : 'Could not load analytics'),
      )
      .finally(() => setLoading(false));
  };

  if (loading && !data) return <AnalyticsSkeleton />;

  const totals = data?.totals;
  const dailySeries = data?.dailySeries ?? [];
  const hubBreakdown = data?.hubBreakdown ?? [];

  const hubMetricData = hubBreakdown.map((hub) => ({
    name: hub.hubName,
    naive: hub.totals.naiveDistanceKm,
    optimized: hub.totals.optimizedDistanceKm,
  }));

  const filteredMetricData = hubBreakdown.length
    ? [
        { metric: 'Distance', value: hubBreakdown[0].savings.distanceSavedPct },
        { metric: 'Cost', value: hubBreakdown[0].savings.costSavedPct },
        { metric: 'CO2', value: hubBreakdown[0].savings.co2SavedPct },
      ]
    : [];

  return (
    <main className="h-full overflow-y-auto bg-slate-50 p-4 lg:p-6">
      <div className="mx-auto max-w-[1600px]">
        <header className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-xl font-bold tracking-tight text-slate-900">Analytics</h1>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg border border-slate-200 bg-white p-1">
              {TIMEFRAMES.map((timeframe) => (
                <button
                  key={timeframe}
                  type="button"
                  onClick={() => {
                    setLoading(true);
                    setError('');
                    setDays(timeframe);
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                    days === timeframe
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {timeframe}D
                </button>
              ))}
            </div>

            <select
              value={hubId}
              onChange={(event) => {
                setLoading(true);
                setError('');
                setHubId(event.target.value);
              }}
              aria-label="Filter analytics by hub"
              className="h-10 min-w-44 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            >
              <option value="">All Hubs</option>
              {hubs.map((hub) => (
                <option key={hub.id} value={hub.id}>
                  {hub.name}
                </option>
              ))}
            </select>
          </div>
        </header>

        {error && (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4" />
              <span>{error}</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={retry}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-bold hover:bg-red-100"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </button>
              <button
                type="button"
                aria-label="Dismiss error"
                onClick={() => setError('')}
                className="rounded-md p-1 hover:bg-red-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {totals && (
          <section className="grid grid-cols-2 overflow-hidden rounded-xl border border-slate-200 bg-white lg:grid-cols-4">
            <KpiCard
              label="Distance Saved"
              value={`${formatNumber(totals.distanceSavedKm)} km`}
              context={`${formatNumber(totals.distanceSavedPct)}% below naive`}
              icon={<Route className="h-4 w-4" />}
            />
            <KpiCard
              label="Cost Saved"
              value={formatCurrency(totals.costSaved)}
              context={`${formatNumber(totals.costSavedPct)}% below naive`}
              icon={<WalletCards className="h-4 w-4" />}
            />
            <KpiCard
              label="CO2 Avoided"
              value={`${formatNumber(totals.co2SavedKg)} kg`}
              context={`${formatNumber(totals.co2SavedPct)}% below naive`}
              icon={<Leaf className="h-4 w-4" />}
            />
            <KpiCard
              label="Total Runs"
              value={formatNumber(totals.totalRuns, 0)}
              context={`${formatNumber(totals.totalOptimizedDistanceKm)} km optimized`}
              icon={<BarChart3 className="h-4 w-4" />}
            />
          </section>
        )}

        {totals?.totalRuns === 0 ? (
          <div className="mt-5 flex h-72 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white text-center">
            <div>
              <BarChart3 className="mx-auto mb-3 h-8 w-8 text-slate-300" />
              <h2 className="font-bold text-slate-800">No route activity in this window</h2>
              <p className="mt-1 text-sm text-slate-500">
                Try another timeframe or choose All Hubs.
              </p>
            </div>
          </div>
        ) : (
          <div className="mt-5 grid gap-5 xl:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white p-4">
              <h2 className="mb-4 text-sm font-bold text-slate-900">Daily Cost</h2>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={dailySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis
                      dataKey="date"
                      tickFormatter={formatDate}
                      tick={{ fill: '#64748b', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#64748b', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(value: number) => `\u20b9${formatNumber(value, 0)}`}
                    />
                    <Tooltip
                      labelFormatter={(label) =>
                        typeof label === 'string' ? formatDate(label) : String(label)
                      }
                    />
                    <Legend />
                    <Area
                      type="monotone"
                      dataKey="naiveCost"
                      name="Naive"
                      stroke="#94a3b8"
                      fill="#cbd5e1"
                      fillOpacity={0.45}
                    />
                    <Area
                      type="monotone"
                      dataKey="optimizedCost"
                      name="Optimized"
                      stroke="#059669"
                      fill="#34d399"
                      fillOpacity={0.45}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-4">
              <h2 className="mb-4 text-sm font-bold text-slate-900">Daily CO2 Emissions</h2>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={dailySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis
                      dataKey="date"
                      tickFormatter={formatDate}
                      tick={{ fill: '#64748b', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#64748b', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(value: number) => `${formatNumber(value)} kg`}
                    />
                    <Tooltip
                      labelFormatter={(label) =>
                        typeof label === 'string' ? formatDate(label) : String(label)
                      }
                    />
                    <Legend />
                    <Area
                      type="monotone"
                      dataKey="naiveCo2Kg"
                      name="Naive"
                      stroke="#94a3b8"
                      fill="#cbd5e1"
                      fillOpacity={0.45}
                    />
                    <Area
                      type="monotone"
                      dataKey="optimizedCo2Kg"
                      name="Optimized"
                      stroke="#059669"
                      fill="#34d399"
                      fillOpacity={0.45}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-4 xl:col-span-2">
              <h2 className="mb-4 text-sm font-bold text-slate-900">
                {hubId ? 'Selected Hub Savings' : 'Hub Distance Comparison'}
              </h2>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  {hubId ? (
                    <BarChart data={filteredMetricData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis
                        dataKey="metric"
                        tick={{ fill: '#64748b', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fill: '#64748b', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(value: number) => `${formatNumber(value)}%`}
                      />
                      <Tooltip />
                      <Bar dataKey="value" name="Savings %" fill="#10b981" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  ) : (
                    <BarChart data={hubMetricData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis
                        dataKey="name"
                        tick={{ fill: '#64748b', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fill: '#64748b', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="naive" name="Naive km" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="optimized" name="Optimized km" fill="#10b981" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
