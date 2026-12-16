import { useClinicalStore } from '../context/clinical';
import React, { useMemo, useState } from 'react';
import { CreditCard, DollarSign, Receipt, FileWarning, Eye } from 'lucide-react';
import { GlassCard } from '../components/ui/GlassCard';
import { GlassBadge } from '../components/ui/GlassBadge';
import { GlassButton } from '../components/ui/GlassButton';
import { GlassModal } from '../components/ui/GlassModal';
import { PageHeader } from '../components/ui/PageHeader';
import { SearchInput } from '../components/ui/SearchInput';
import { FilterTabs } from '../components/ui/FilterTabs';
import { EmptyState } from '../components/ui/EmptyState';
import { useSort } from '../hooks/useSort';
import { SortableHeader, TableHeader } from '../components/ui/DataTable';
import { MiniStat } from '../components/ui/StatCard';
import { useNavigate } from 'react-router-dom';
import { useSearchParams } from 'react-router-dom';
import { useBilling } from '../context/BillingContext';
import { useAIActions } from '../context/AIActionsContext';
import { useToast } from '../context/ToastContext';
import type { Bill } from '../types';

const statusVariant = (status: string) => {
  switch (status) {
    case 'Paid': return 'success' as const;
    case 'Pending': return 'warning' as const;
    case 'Overdue': return 'danger' as const;
    default: return 'default' as const;
  }
};

export const Billing: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [params, setParams] = useSearchParams();
  const { sortKey, direction, onSort, sortRows } = useSort<Bill>('date', 'desc');
  const { bills, updateBill } = useBilling();
  const selected = bills.find(bill => bill.id === params.get('invoice')) ?? null;
  const setSelected = (bill: Bill | null) => {
    const next = new URLSearchParams(params);
    if (bill) next.set('invoice', bill.id);
    else next.delete('invoice');
    setParams(next, { replace: true });
  };
  const { pending } = useAIActions();
  const store = useClinicalStore();
  const { toast } = useToast();
  const navigate = useNavigate();
  // Reminders this role can approve; the banner points at them instead of a filter.
  const reminders = pending.filter(a => a.reminder).length;

  const recordPayment = async (bill: Bill) => {
    updateBill(bill.id, { status: 'Paid', paymentMethod: 'Paid at desk' });
    if (!await store.flush()) return;
    setSelected(null);
    toast('Payment recorded', {
      description: `${bill.id} · $${bill.total.toFixed(2)} from ${bill.patientName}`,
      variant: 'success',
      action: { label: 'Undo', onClick: () => updateBill(bill.id, { status: bill.status, paymentMethod: bill.paymentMethod }) },
    });
  };

  const statusTabs = useMemo(() => [
    { label: 'All invoices', value: 'all', count: bills.length },
    { label: 'Paid', value: 'Paid', count: bills.filter(b => b.status === 'Paid').length },
    { label: 'Pending', value: 'Pending', count: bills.filter(b => b.status === 'Pending').length },
    { label: 'Overdue', value: 'Overdue', count: bills.filter(b => b.status === 'Overdue').length },
  ], [bills]);

  const query = searchTerm.trim().toLowerCase();
  const filteredBills = useMemo(() => {
    const rows = bills.filter(bill => {
      const matchesSearch =
        !query ||
        bill.patientName.toLowerCase().includes(query) ||
        bill.id.toLowerCase().includes(query);
      const matchesStatus = statusFilter === 'all' || bill.status === statusFilter ||
        (statusFilter === 'open' && bill.status !== 'Paid');
      return matchesSearch && matchesStatus;
    });
    return sortRows(rows, {
      id: b => b.id,
      patientName: b => b.patientName,
      date: b => b.date,
      total: b => b.total,
      status: b => b.status,
    });
  }, [bills, query, statusFilter, sortRows]);

  const totalRevenue = bills.filter(b => b.status === 'Paid').reduce((sum, b) => sum + b.total, 0);
  const pendingAmount = bills
    .filter(b => b.status === 'Pending' || b.status === 'Overdue')
    .reduce((sum, b) => sum + b.total, 0);
  const overdueCount = bills.filter(b => b.status === 'Overdue').length;

  const isFiltered = query !== '' || statusFilter !== 'all';
  const resetFilters = () => { setSearchTerm(''); setStatusFilter('all'); };

  return (
    <div className="space-y-5">
      <PageHeader
        department="billing"
        title="Billing"
        subtitle="Track invoices, payments, and outstanding balances"
      />

      {overdueCount > 0 && (
        <div className="reveal flex flex-wrap items-center gap-3 p-4 rounded-2xl bg-red-500/[0.07] border border-red-500/20">
          <FileWarning className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
          <div className="flex-1 basis-48 min-w-0">
            <p className="text-sm font-semibold text-app">
              {overdueCount} invoice{overdueCount === 1 ? ' is' : 's are'} overdue
            </p>
            <p className="text-xs text-app-muted mt-0.5">
              {reminders > 0
                ? `${reminders} reminder email${reminders === 1 ? ' is' : 's are'} written and waiting for your approval.`
                : 'Review overdue invoices and payment details.'}
            </p>
          </div>
          {reminders > 0 ? (
            <GlassButton variant="primary" size="sm" onClick={() => navigate('/approvals')}>
              Review {reminders} reminder{reminders === 1 ? '' : 's'}
            </GlassButton>
          ) : (
            <GlassButton variant="ghost" size="sm" onClick={() => setStatusFilter('Overdue')}>
              Review
            </GlassButton>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {([
          ['Paid', 'Collected', totalRevenue, DollarSign, 'text-emerald-400', 'bg-emerald-500/15'],
          ['open', 'Outstanding', pendingAmount, CreditCard, 'text-amber-400', 'bg-amber-500/15'],
          ['all', 'All invoices', bills.length, Receipt, 'text-primary-light', 'bg-primary/15'],
        ] as const).map(([key, label, value, icon, tint, ring]) => (
          <button key={key} aria-pressed={statusFilter === key} onClick={() => setStatusFilter(statusFilter === key ? 'all' : key)}
            className="last:col-span-2 sm:last:col-span-1 rounded-2xl text-left focus-ring">
            <MiniStat icon={icon} label={label} value={value} tint={tint} ring={ring}
              prefix={key === 'all' ? undefined : '$'} decimals={key === 'all' ? 0 : 2} />
          </button>
        ))}
      </div>

      <GlassCard padding="none" hover={false} className="overflow-hidden">
        <div className="p-4 flex flex-wrap items-center justify-between gap-3 border-b border-line">
          <SearchInput
            width="md"
            placeholder="Patient name or invoice ID"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            aria-label="Search invoices"
          />
          <FilterTabs
            tabs={statusTabs}
            value={statusFilter}
            onChange={setStatusFilter}
            label="Filter invoices by status"
          />
        </div>
        {statusFilter === 'open' && <p role="status" className="px-4 py-2 text-sm text-app-muted">Showing pending and overdue invoices</p>}
        {filteredBills.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="No invoices match your filters"
            description="Try a different patient name or invoice ID, or clear the status filter to see everything."
            action={isFiltered ? { label: 'Clear filters', onClick: resetFilters } : undefined}
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full">
                <caption className="sr-only">
                  Invoices, sortable by ID, patient, date, total, and status
                </caption>
                <thead className="bg-[var(--surface-2)] border-b border-[var(--border)]">
                  <tr>
                    <SortableHeader label="Invoice ID" columnKey="id" activeKey={sortKey} direction={direction} onSort={onSort} />
                    <SortableHeader label="Patient" columnKey="patientName" activeKey={sortKey} direction={direction} onSort={onSort} />
                    <SortableHeader label="Date" columnKey="date" activeKey={sortKey} direction={direction} onSort={onSort} />
                    <TableHeader>Items</TableHeader>
                    <SortableHeader label="Total" columnKey="total" activeKey={sortKey} direction={direction} onSort={onSort} align="right" />
                    <SortableHeader label="Status" columnKey="status" activeKey={sortKey} direction={direction} onSort={onSort} align="center" />
                    <TableHeader align="right"><span className="sr-only">Actions</span></TableHeader>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {filteredBills.map((bill, i) => (
                    <tr
                      key={bill.id}
                      className="reveal hover:bg-[var(--surface-2)] transition-colors"
                      style={{ animationDelay: `${Math.min(i, 12) * 35}ms` }}
                    >
                      <td className="px-6 py-4 text-app-muted font-mono text-sm">{bill.id}</td>
                      <td className="px-6 py-4 text-app font-medium">{bill.patientName}</td>
                      <td className="px-6 py-4 text-app-muted text-sm">{bill.date}</td>
                      <td className="px-6 py-4 text-app-muted text-sm">{bill.items.length} items</td>
                      <td className="px-6 py-4 text-right font-semibold text-app tabular-nums">
                        ${bill.total.toFixed(2)}
                      </td>
                      <td className="px-6 py-4 text-center">
                        <GlassBadge variant={statusVariant(bill.status)} size="sm">{bill.status}</GlassBadge>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <GlassButton
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelected(bill)}
                          aria-label={`View invoice ${bill.id}`}
                        >
                          <Eye className="w-4 h-4" />
                        </GlassButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-6 py-3 border-t border-[var(--border)] text-xs text-app-subtle">
              Showing {filteredBills.length} of {bills.length} invoices
            </div>
          </>
        )}
      </GlassCard>

      <GlassModal
        isOpen={selected !== null}
        onClose={() => setSelected(null)}
        title={selected ? `Invoice ${selected.id}` : ''}
        description={selected ? `${selected.patientName} · ${selected.date}` : undefined}
        size="lg"
        footer={
          <>
            <GlassButton variant="ghost" onClick={() => setSelected(null)}>Close</GlassButton>
            {selected && selected.status !== 'Paid' && (
              <GlassButton variant="primary" onClick={() => recordPayment(selected)}>
                <DollarSign className="w-4 h-4" /> Record payment
              </GlassButton>
            )}
          </>
        }
      >
        {selected && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <GlassBadge variant={statusVariant(selected.status)}>{selected.status}</GlassBadge>
              <p className="text-2xl font-bold text-app tabular-nums">${selected.total.toFixed(2)}</p>
            </div>

            <div className="rounded-xl border border-[var(--border)] overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-[var(--surface-2)]">
                  <tr>
                    <TableHeader className="!py-2.5 !px-4">Line item</TableHeader>
                    <TableHeader align="center" className="!py-2.5 !px-4">Qty</TableHeader>
                    <TableHeader align="right" className="!py-2.5 !px-4">Unit</TableHeader>
                    <TableHeader align="right" className="!py-2.5 !px-4">Amount</TableHeader>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {selected.items.map(item => (
                    <tr key={item.id}>
                      <td className="px-4 py-3 text-app">{item.description}</td>
                      <td className="px-4 py-3 text-center text-app-muted tabular-nums">{item.quantity}</td>
                      <td className="px-4 py-3 text-right text-app-muted tabular-nums">${item.unitPrice.toFixed(2)}</td>
                      <td className="px-4 py-3 text-right text-app font-medium tabular-nums">${item.total.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-app-muted">Subtotal</dt>
                <dd className="text-app tabular-nums">${selected.subtotal.toFixed(2)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-app-muted">Tax</dt>
                <dd className="text-app tabular-nums">${selected.tax.toFixed(2)}</dd>
              </div>
              {selected.discount > 0 && (
                <div className="flex justify-between">
                  <dt className="text-app-muted">Discount</dt>
                  <dd className="text-emerald-400 tabular-nums">-${selected.discount.toFixed(2)}</dd>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-[var(--border)] font-semibold">
                <dt className="text-app">Total</dt>
                <dd className="text-app tabular-nums">${selected.total.toFixed(2)}</dd>
              </div>
              {selected.paymentMethod && (
                <div className="flex justify-between pt-1">
                  <dt className="text-app-muted">Payment method</dt>
                  <dd className="text-app-muted">{selected.paymentMethod}</dd>
                </div>
              )}
            </dl>
          </div>
        )}
      </GlassModal>
    </div>
  );
};
