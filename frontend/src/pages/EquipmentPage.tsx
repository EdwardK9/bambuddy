import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Edit3, Wrench } from 'lucide-react';
import { api } from '../api/client';
import type { Equipment, EquipmentCreate } from '../api/client';
import { Card, CardHeader, CardContent } from '../components/Card';
import { Button } from '../components/Button';
import { ConfirmModal } from '../components/ConfirmModal';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';

const CATEGORIES: Equipment['category'][] = ['nozzle', 'build_plate', 'hotend', 'tool', 'kit', 'other'];

const emptyForm: EquipmentCreate = {
  category: 'nozzle',
  name: '',
  brand: '',
  model_no: '',
  size: '',
  barcode: '',
  status: 'active',
  purchased_at: null,
  price_paid: null,
  quantity: 1,
  wear_limit_hours: null,
  notes: '',
};

const inputClass =
  'w-full px-3 py-2 bg-bambu-dark border border-bambu-dark-tertiary rounded-lg text-white text-sm focus:border-bambu-green focus:outline-none';
const labelClass = 'block text-xs text-bambu-gray mb-1.5';

export function EquipmentPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { hasPermission } = useAuth();

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Equipment | null>(null);
  const [form, setForm] = useState<EquipmentCreate>(emptyForm);
  const [deleteTarget, setDeleteTarget] = useState<Equipment | null>(null);

  const { data: items, isLoading } = useQuery({
    queryKey: ['equipment'],
    queryFn: api.getEquipment,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['equipment'] });

  const createMutation = useMutation({
    mutationFn: (data: EquipmentCreate) => api.createEquipment(data),
    onSuccess: () => {
      invalidate();
      showToast(t('equipment.added'));
      setShowForm(false);
    },
    onError: (error: Error) => showToast(error.message, 'error'),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: EquipmentCreate }) => api.updateEquipment(id, data),
    onSuccess: () => {
      invalidate();
      showToast(t('equipment.updated'));
      setShowForm(false);
      setEditing(null);
    },
    onError: (error: Error) => showToast(error.message, 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.deleteEquipment(id),
    onSuccess: () => {
      invalidate();
      showToast(t('equipment.deleted'));
      setDeleteTarget(null);
    },
    onError: (error: Error) => showToast(error.message, 'error'),
  });

  const logMaintenanceMutation = useMutation({
    mutationFn: (id: number) => api.addEquipmentHistory(id, { event_type: 'maintenance' }),
    onSuccess: () => {
      invalidate();
      showToast(t('equipment.maintenanceLogged'));
    },
    onError: (error: Error) => showToast(error.message, 'error'),
  });

  const openAdd = () => {
    setEditing(null);
    setForm(emptyForm);
    setShowForm(true);
  };

  const openEdit = (item: Equipment) => {
    setEditing(item);
    setForm({
      category: item.category,
      name: item.name,
      brand: item.brand ?? '',
      model_no: item.model_no ?? '',
      size: item.size ?? '',
      barcode: item.barcode ?? '',
      status: item.status,
      purchased_at: item.purchased_at,
      price_paid: item.price_paid,
      quantity: item.quantity,
      wear_limit_hours: item.wear_limit_hours,
      notes: item.notes ?? '',
    });
    setShowForm(true);
  };

  const handleSubmit = () => {
    if (!form.name.trim()) return;
    const payload: EquipmentCreate = {
      ...form,
      brand: form.brand || null,
      model_no: form.model_no || null,
      size: form.size || null,
      barcode: form.barcode || null,
      notes: form.notes || null,
    };
    if (editing) {
      updateMutation.mutate({ id: editing.id, data: payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const canUpdate = hasPermission('equipment:update');
  const canDelete = hasPermission('equipment:delete');
  const canWrite = hasPermission('equipment:create') || canUpdate;
  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-white">{t('nav.equipment')}</h1>
        {hasPermission('equipment:create') && (
          <Button onClick={openAdd}>
            <Plus className="w-4 h-4" />
            {t('equipment.add')}
          </Button>
        )}
      </div>

      <Card>
        <CardContent>
          {isLoading ? (
            <p className="text-bambu-gray text-sm">{t('common.loading')}</p>
          ) : !items || items.length === 0 ? (
            <p className="text-bambu-gray text-sm">{t('equipment.empty')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-bambu-gray border-b border-bambu-dark-tertiary">
                    <th className="py-2 pr-4 font-medium">{t('equipment.category')}</th>
                    <th className="py-2 pr-4 font-medium">{t('common.name')}</th>
                    <th className="py-2 pr-4 font-medium">{t('equipment.brandModel')}</th>
                    <th className="py-2 pr-4 font-medium">{t('common.status')}</th>
                    <th className="py-2 pr-4 font-medium">{t('equipment.hoursUsed')}</th>
                    <th className="py-2 pr-4 font-medium text-right">{t('common.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id} className="border-b border-bambu-dark-tertiary/50">
                      <td className="py-2 pr-4 text-white capitalize">{t(`equipment.categories.${item.category}`)}</td>
                      <td className="py-2 pr-4 text-white">{item.name}</td>
                      <td className="py-2 pr-4 text-bambu-gray">
                        {[item.brand, item.model_no].filter(Boolean).join(' · ') || '—'}
                      </td>
                      <td className="py-2 pr-4">
                        <span className={item.status === 'active' ? 'text-bambu-green' : 'text-bambu-gray'}>
                          {item.status === 'active' ? t('common.enabled') : t('equipment.retired')}
                        </span>
                      </td>
                      <td className="py-2 pr-4 text-bambu-gray">
                        {item.hours_used.toFixed(1)}h
                        {item.wear_limit_hours ? ` / ${item.wear_limit_hours}h` : ''}
                      </td>
                      <td className="py-2 pr-4">
                        <div className="flex items-center justify-end gap-3">
                          {canUpdate && (
                            <button
                              type="button"
                              title={t('equipment.logMaintenance') ?? undefined}
                              onClick={() => logMaintenanceMutation.mutate(item.id)}
                              className="text-bambu-gray hover:text-bambu-green transition-colors"
                            >
                              <Wrench className="w-4 h-4" />
                            </button>
                          )}
                          {canUpdate && (
                            <button
                              type="button"
                              title={t('common.edit') ?? undefined}
                              onClick={() => openEdit(item)}
                              className="text-bambu-gray hover:text-white transition-colors"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              title={t('common.delete') ?? undefined}
                              onClick={() => setDeleteTarget(item)}
                              className="text-bambu-gray hover:text-red-500 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {showForm && canWrite && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50"
          onClick={() => setShowForm(false)}
        >
          <Card className="w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
            <CardHeader>
              <h3 className="text-lg font-semibold text-white">
                {editing ? t('equipment.editTitle') : t('equipment.addTitle')}
              </h3>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>{t('equipment.category')}</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value as Equipment['category'] })}
                    className={inputClass}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {t(`equipment.categories.${c}`)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>{t('common.status')}</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as Equipment['status'] })}
                    className={inputClass}
                  >
                    <option value="active">{t('common.enabled')}</option>
                    <option value="retired">{t('equipment.retired')}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className={labelClass}>{t('common.name')}</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className={inputClass}
                  placeholder={t('equipment.namePlaceholder') ?? undefined}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>{t('equipment.brand')}</label>
                  <input
                    type="text"
                    value={form.brand ?? ''}
                    onChange={(e) => setForm({ ...form, brand: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>{t('equipment.modelNo')}</label>
                  <input
                    type="text"
                    value={form.model_no ?? ''}
                    onChange={(e) => setForm({ ...form, model_no: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>{t('equipment.size')}</label>
                  <input
                    type="text"
                    value={form.size ?? ''}
                    onChange={(e) => setForm({ ...form, size: e.target.value })}
                    placeholder="0.4mm"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>{t('equipment.wearLimitHours')}</label>
                  <input
                    type="number"
                    value={form.wear_limit_hours ?? ''}
                    onChange={(e) =>
                      setForm({ ...form, wear_limit_hours: e.target.value ? Number(e.target.value) : null })
                    }
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>{t('equipment.pricePaid')}</label>
                  <input
                    type="number"
                    value={form.price_paid ?? ''}
                    onChange={(e) => setForm({ ...form, price_paid: e.target.value ? Number(e.target.value) : null })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>{t('equipment.barcode')}</label>
                  <input
                    type="text"
                    value={form.barcode ?? ''}
                    onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className={labelClass}>{t('equipment.notes')}</label>
                <textarea
                  value={form.notes ?? ''}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  rows={2}
                  className={inputClass}
                />
              </div>

              <div className="flex gap-3 pt-2">
                <Button variant="secondary" className="flex-1" onClick={() => setShowForm(false)}>
                  {t('common.cancel')}
                </Button>
                <Button className="flex-1" onClick={handleSubmit} disabled={!form.name.trim() || isSaving}>
                  {t('common.save')}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {deleteTarget && (
        <ConfirmModal
          title={t('equipment.deleteTitle')}
          message={t('equipment.deleteMessage', { name: deleteTarget.name })}
          variant="danger"
          confirmText={t('common.delete')}
          isLoading={deleteMutation.isPending}
          onConfirm={() => deleteMutation.mutate(deleteTarget.id)}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
