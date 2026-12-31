import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  Edit3,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import {
  ApiError,
  createVehicle,
  deleteVehicle,
  fetchVehicles,
  updateVehicle,
  type CreateVehicleInput,
  type UpdateVehicleInput,
  type VehicleDto,
  type VehicleImageKey,
  type VehiclePowertrain,
  type VehicleStatus,
} from '../lib/api';

interface VehicleFormState {
  name: string;
  plateNumber: string;
  powertrain: VehiclePowertrain;
  capacityKg: string;
  costPerKm: string;
  co2PerKm: string;
  status: VehicleStatus;
  imageKey: VehicleImageKey;
}

const EMPTY_FORM: VehicleFormState = {
  name: '',
  plateNumber: '',
  powertrain: 'electric',
  capacityKg: '1500',
  costPerKm: '12',
  co2PerKm: '0',
  status: 'active',
  imageKey: 'van',
};

function vehicleToForm(vehicle: VehicleDto): VehicleFormState {
  return {
    name: vehicle.name,
    plateNumber: vehicle.plateNumber,
    powertrain: vehicle.powertrain,
    capacityKg: String(vehicle.capacityKg),
    costPerKm: String(vehicle.costPerKm),
    co2PerKm: String(vehicle.co2PerKm),
    status: vehicle.status,
    imageKey: vehicle.imageKey,
  };
}

export default function FleetPage() {
  const { user } = useAuth();
  const [vehicles, setVehicles] = useState<VehicleDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | string | null>(null);
  const [search, setSearch] = useState('');
  const [powertrainFilter, setPowertrainFilter] = useState<'all' | VehiclePowertrain>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | VehicleStatus>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<VehicleDto | null>(null);
  const [form, setForm] = useState<VehicleFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<VehicleDto | null>(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);

  const canEdit = user?.role === 'admin' || user?.role === 'dispatcher';
  const canDelete = user?.role === 'admin';

  const loadVehicles = async () => {
    setLoading(true);
    setError(null);
    try {
      setVehicles(await fetchVehicles());
    } catch (err) {
      setError(err instanceof ApiError ? err : 'Could not load the fleet.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadVehicles();
  }, []);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return vehicles.filter((vehicle) => {
      const matchesSearch =
        !query ||
        vehicle.name.toLowerCase().includes(query) ||
        vehicle.plateNumber.toLowerCase().includes(query);
      return (
        matchesSearch &&
        (powertrainFilter === 'all' || vehicle.powertrain === powertrainFilter) &&
        (statusFilter === 'all' || vehicle.status === statusFilter)
      );
    });
  }, [vehicles, search, powertrainFilter, statusFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setFormOpen(true);
  };

  const openEdit = (vehicle: VehicleDto) => {
    setEditing(vehicle);
    setForm(vehicleToForm(vehicle));
    setFieldErrors({});
    setFormOpen(true);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFieldErrors({});
    setSubmitting(true);

    const capacityKg = Number(form.capacityKg);
    const costPerKm = Number(form.costPerKm);
    const co2PerKm = Number(form.co2PerKm);

    if (!Number.isFinite(capacityKg) || !Number.isFinite(costPerKm) || !Number.isFinite(co2PerKm)) {
      setFieldErrors({
        capacityKg: !Number.isFinite(capacityKg) ? 'Enter a valid capacity' : '',
        costPerKm: !Number.isFinite(costPerKm) ? 'Enter a valid cost' : '',
        co2PerKm: !Number.isFinite(co2PerKm) ? 'Enter a valid CO₂ value' : '',
      });
      setSubmitting(false);
      return;
    }

    const input: CreateVehicleInput | UpdateVehicleInput = {
      name: form.name.trim(),
      plateNumber: form.plateNumber.trim().toUpperCase(),
      powertrain: form.powertrain,
      capacityKg,
      costPerKm,
      co2PerKm,
      status: form.status,
      imageKey: form.imageKey,
    };

    try {
      if (editing) {
        await updateVehicle(editing.id, input);
      } else {
        await createVehicle(input as CreateVehicleInput);
      }
      setFormOpen(false);
      await loadVehicles();
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(
          (err.details ?? []).reduce<Record<string, string>>((result, detail) => {
            result[detail.field] = detail.message;
            return result;
          }, {}),
        );
        if (!err.details?.length) setError(err);
      } else {
        setError('Could not save the vehicle.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusToggle = async (vehicle: VehicleDto) => {
    const status: VehicleStatus =
      vehicle.status === 'active' ? 'maintenance' : 'active';
    try {
      await updateVehicle(vehicle.id, { status });
      await loadVehicles();
    } catch (err) {
      setError(err instanceof ApiError ? err : 'Could not update vehicle status.');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleteSubmitting(true);
    try {
      await deleteVehicle(deleteTarget.id);
      setDeleteTarget(null);
      await loadVehicles();
    } catch (err) {
      setError(err instanceof ApiError ? err : 'Could not delete the vehicle.');
      setDeleteTarget(null);
    } finally {
      setDeleteSubmitting(false);
    }
  };

  const badgeForStatus = (status: VehicleStatus) => {
    if (status === 'active') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (status === 'maintenance') return 'bg-amber-50 text-amber-700 border-amber-200';
    return 'bg-slate-100 text-slate-500 border-slate-200';
  };

  const badgeForPowertrain = (powertrain: VehiclePowertrain) =>
    powertrain === 'electric'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : 'bg-slate-100 text-slate-700 border-slate-200';

  const errorMessage =
    error instanceof ApiError
      ? error.message
      : error ?? null;

  return (
    <div className="h-full overflow-y-auto bg-slate-50 p-4 sm:p-6 lg:p-8" style={{ fontFamily: "'Outfit', sans-serif" }}>
      <div className="max-w-[1400px] mx-auto space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Fleet Management</h1>
            <p className="text-sm text-slate-500 mt-1">Live vehicle capacity and operating metrics</p>
          </div>
          {canEdit && (
            <button type="button" onClick={openCreate} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800 transition-colors">
              <Plus className="w-4 h-4" /> Create Vehicle
            </button>
          )}
        </div>

        {user?.role === 'driver' && (
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 flex items-center gap-2">
            <Truck className="w-4 h-4 text-slate-400" />
            Read-only view. Editing requires dispatcher or admin access.
          </div>
        )}

        {errorMessage && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 flex items-center justify-between gap-3">
            <span className="flex items-center gap-2"><AlertTriangle className="w-4 h-4" /> {errorMessage}</span>
            <div className="flex items-center gap-2 shrink-0">
              <button type="button" onClick={() => void loadVehicles()} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-white text-xs font-bold">
                <RefreshCw className="w-3.5 h-3.5" /> Retry
              </button>
              <button type="button" aria-label="Dismiss error" onClick={() => setError(null)} className="p-1.5 rounded-lg hover:bg-rose-100">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Total Vehicles', value: vehicles.length, icon: Truck, tone: 'text-slate-900' },
            { label: 'Active', value: vehicles.filter((v) => v.status === 'active').length, icon: BatteryCharging, tone: 'text-emerald-600' },
            { label: 'Maintenance', value: vehicles.filter((v) => v.status === 'maintenance').length, icon: Wrench, tone: 'text-amber-600' },
            { label: 'Electric', value: vehicles.filter((v) => v.powertrain === 'electric').length, icon: BatteryCharging, tone: 'text-emerald-600' },
          ].map(({ label, value, icon: Icon, tone }) => (
            <div key={label} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-widest text-slate-500">{label}</p>
                <Icon className={`w-4 h-4 ${tone}`} />
              </div>
              <p className={`mt-2 text-2xl font-bold ${tone}`} style={{ fontFamily: "'JetBrains Mono', monospace" }}>{value}</p>
            </div>
          ))}
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name or plate number" className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900" />
            </div>
            <select value={powertrainFilter} onChange={(event) => setPowertrainFilter(event.target.value as 'all' | VehiclePowertrain)} className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white">
              <option value="all">All powertrains</option>
              <option value="electric">Electric</option>
              <option value="diesel">Diesel</option>
            </select>
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as 'all' | VehicleStatus)} className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white">
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="maintenance">Maintenance</option>
              <option value="retired">Retired</option>
            </select>
          </div>

          {loading ? (
            <div className="h-64 flex items-center justify-center text-slate-500 gap-2"><Loader2 className="w-5 h-5 animate-spin" /> Loading fleet…</div>
          ) : filtered.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-slate-500"><Truck className="w-8 h-8 mb-3 text-slate-300" /><p className="font-semibold">No vehicles found</p></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-widest text-slate-500 bg-slate-50 border-b border-slate-200">
                    <th className="px-4 py-3 font-bold">Name</th>
                    <th className="px-4 py-3 font-bold">Plate</th>
                    <th className="px-4 py-3 font-bold">Powertrain</th>
                    <th className="px-4 py-3 font-bold">Capacity</th>
                    <th className="px-4 py-3 font-bold">Cost/km</th>
                    <th className="px-4 py-3 font-bold">CO₂/km</th>
                    <th className="px-4 py-3 font-bold">Status</th>
                    {(canEdit || canDelete) && <th className="px-4 py-3 font-bold text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((vehicle) => (
                    <tr key={vehicle.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60">
                      <td className="px-4 py-3"><div className="font-bold text-slate-900">{vehicle.name}</div>{vehicle.isDemo && <span className="mt-1 inline-flex rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest text-slate-500">Demo</span>}</td>
                      <td className="px-4 py-3 font-bold text-slate-700" style={{ fontFamily: "'JetBrains Mono', monospace" }}>{vehicle.plateNumber}</td>
                      <td className="px-4 py-3"><span className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest ${badgeForPowertrain(vehicle.powertrain)}`}>{vehicle.powertrain}</span></td>
                      <td className="px-4 py-3 text-slate-700">{vehicle.capacityKg.toLocaleString()} kg</td>
                      <td className="px-4 py-3 text-slate-700">₹{vehicle.costPerKm}</td>
                      <td className="px-4 py-3 text-slate-700">{vehicle.co2PerKm} kg</td>
                      <td className="px-4 py-3"><span className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest ${badgeForStatus(vehicle.status)}`}>{vehicle.status}</span></td>
                      {(canEdit || canDelete) && (
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-1.5">
                            {canEdit && <button type="button" title="Quick status toggle" onClick={() => void handleStatusToggle(vehicle)} className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:border-amber-300 hover:text-amber-700"><RefreshCw className="w-4 h-4" /></button>}
                            {canEdit && <button type="button" title="Edit vehicle" onClick={() => openEdit(vehicle)} className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:border-slate-900 hover:text-slate-900"><Edit3 className="w-4 h-4" /></button>}
                            {canDelete && <button type="button" title="Delete vehicle" onClick={() => setDeleteTarget(vehicle)} className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:border-rose-300 hover:text-rose-700"><Trash2 className="w-4 h-4" /></button>}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {formOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm p-4 flex items-center justify-center">
          <div className="w-full max-w-xl max-h-[calc(100vh-2rem)] overflow-y-auto bg-white rounded-2xl border border-slate-200 shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">{editing ? 'Edit Vehicle' : 'Create Vehicle'}</h2>
              <button type="button" onClick={() => setFormOpen(false)} className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-900"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Name" error={fieldErrors.name}>
                  <input required minLength={2} maxLength={80} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="form-input" />
                </Field>
                <Field label="Plate Number" error={fieldErrors.plateNumber}>
                  <input required minLength={4} maxLength={20} value={form.plateNumber} onChange={(event) => setForm({ ...form, plateNumber: event.target.value.toUpperCase() })} className="form-input" style={{ fontFamily: "'JetBrains Mono', monospace" }} />
                </Field>
                <Field label="Powertrain" error={fieldErrors.powertrain}>
                  <select value={form.powertrain} onChange={(event) => setForm({ ...form, powertrain: event.target.value as VehiclePowertrain })} className="form-input"><option value="electric">Electric</option><option value="diesel">Diesel</option></select>
                </Field>
                <Field label="Status" error={fieldErrors.status}>
                  <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as VehicleStatus })} className="form-input"><option value="active">Active</option><option value="maintenance">Maintenance</option><option value="retired">Retired</option></select>
                </Field>
                <Field label="Capacity (kg)" error={fieldErrors.capacityKg}>
                  <input required type="number" min={100} max={50000} step={1} value={form.capacityKg} onChange={(event) => setForm({ ...form, capacityKg: event.target.value })} className="form-input" />
                </Field>
                <Field label="Cost per km" error={fieldErrors.costPerKm}>
                  <input required type="number" min={0} max={10000} step="0.01" value={form.costPerKm} onChange={(event) => setForm({ ...form, costPerKm: event.target.value })} className="form-input" />
                </Field>
                <Field label="CO₂ per km" error={fieldErrors.co2PerKm}>
                  <input required type="number" min={0} max={100} step="0.01" value={form.co2PerKm} onChange={(event) => setForm({ ...form, co2PerKm: event.target.value })} className="form-input" />
                </Field>
                <Field label="Image Key" error={fieldErrors.imageKey}>
                  <select value={form.imageKey} onChange={(event) => setForm({ ...form, imageKey: event.target.value as VehicleImageKey })} className="form-input"><option value="van">Van</option><option value="heavy">Heavy</option><option value="reefer">Reefer</option><option value="diesel">Diesel</option></select>
                </Field>
              </div>
              {error instanceof ApiError && error.details?.length ? (
                <div className="text-xs text-rose-600">Review the highlighted fields before retrying.</div>
              ) : null}
              <div className="pt-2 flex justify-end gap-3">
                <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-600 hover:bg-slate-50">Cancel</button>
                <button type="submit" disabled={submitting} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800 disabled:opacity-60">
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  {editing ? 'Save Changes' : 'Create Vehicle'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm p-4 flex items-center justify-center">
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-6">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-rose-50 text-rose-600"><Trash2 className="w-5 h-5" /></div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">Delete vehicle?</h2>
                <p className="mt-2 text-sm text-slate-600"><span className="font-bold text-slate-900">{deleteTarget.name}</span> · <span style={{ fontFamily: "'JetBrains Mono', monospace" }}>{deleteTarget.plateNumber}</span></p>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setDeleteTarget(null)} className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-600">Cancel</button>
              <button type="button" disabled={deleteSubmitting} onClick={() => void handleDelete()} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 text-white text-sm font-bold hover:bg-rose-700 disabled:opacity-60">{deleteSubmitting && <Loader2 className="w-4 h-4 animate-spin" />} Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-semibold text-slate-500 uppercase tracking-widest mb-1.5">{label}</span>
      {children}
      {error && <span className="block mt-1 text-xs text-rose-600">{error}</span>}
    </label>
  );
}
