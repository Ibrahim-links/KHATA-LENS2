import { useMemo, useState, type FormEvent } from "react";
import {
  Search,
  UserPlus,
  ArrowRight,
  Edit2,
  Trash2,
  X,
  Phone,
  Users,
} from "lucide-react";
import type { Customer } from "../types";
import type { EnrichedCustomer } from "./DashboardView";
import { formatPKR, isValidPKPhone } from "../lib/format";
import { ConfirmDialog } from "./ConfirmDialog";

interface CustomersViewProps {
  enrichedCustomers: EnrichedCustomer[];
  onOpenCustomer: (customerId: string) => void;
  onAddCustomer: (data: { name: string; phone: string; notes: string }) => void;
  onUpdateCustomer: (
    id: string,
    data: { name: string; phone: string; notes: string }
  ) => void;
  onDeleteCustomer: (id: string) => void;
}

type SortKey = "balance_desc" | "balance_asc" | "name_asc" | "overdue_first";
type FilterTab = "all" | "owes" | "overdue" | "at_risk";

export function CustomersView({
  enrichedCustomers,
  onOpenCustomer,
  onAddCustomer,
  onUpdateCustomer,
  onDeleteCustomer,
}: CustomersViewProps) {
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("balance_desc");
  const [filterTab, setFilterTab] = useState<FilterTab>("all");

  const [formOpen, setFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [notesInput, setNotesInput] = useState("");
  const [formError, setFormError] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);

  const openAddModal = () => {
    setEditingCustomer(null);
    setNameInput("");
    setPhoneInput("");
    setNotesInput("");
    setFormError("");
    setFormOpen(true);
  };

  const openEditModal = (c: Customer) => {
    setEditingCustomer(c);
    setNameInput(c.name);
    setPhoneInput(c.phone);
    setNotesInput(c.notes);
    setFormError("");
    setFormOpen(true);
  };

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = nameInput.trim();
    if (!trimmedName) {
      setFormError("Customer name is required.");
      return;
    }
    if (phoneInput.trim() && !isValidPKPhone(phoneInput)) {
      setFormError("Enter a valid Pakistani phone number (e.g. 0300-1234567).");
      return;
    }

    if (editingCustomer) {
      onUpdateCustomer(editingCustomer.id, {
        name: trimmedName,
        phone: phoneInput.trim(),
        notes: notesInput.trim(),
      });
    } else {
      onAddCustomer({
        name: trimmedName,
        phone: phoneInput.trim(),
        notes: notesInput.trim(),
      });
    }
    setFormOpen(false);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedCustomers
      .filter(({ customer, assessment }) => {
        if (filterTab === "owes" && assessment.currentBalance <= 0) return false;
        if (filterTab === "overdue" && !assessment.isOverdue) return false;
        if (filterTab === "at_risk" && assessment.score !== "At Risk") return false;
        if (!q) return true;
        return (
          customer.name.toLowerCase().includes(q) ||
          customer.phone.toLowerCase().includes(q) ||
          customer.notes.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === "balance_desc") {
          return b.assessment.currentBalance - a.assessment.currentBalance;
        }
        if (sortBy === "balance_asc") {
          return a.assessment.currentBalance - b.assessment.currentBalance;
        }
        if (sortBy === "name_asc") {
          return a.customer.name.localeCompare(b.customer.name);
        }
        // overdue_first
        const ovA = a.assessment.isOverdue ? 1 : 0;
        const ovB = b.assessment.isOverdue ? 1 : 0;
        if (ovA !== ovB) return ovB - ovA;
        return b.assessment.currentBalance - a.assessment.currentBalance;
      });
  }, [enrichedCustomers, search, filterTab, sortBy]);

  const scoreClass = (score: string) => {
    if (score === "Reliable") return "text-[#0F7B4F]";
    if (score === "Watch") return "text-amber-700";
    return "text-red-700";
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Customers
          </h1>
          <p className="text-sm text-slate-500">
            Search, sort by balance, or manage your customer khata accounts
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0F7B4F] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0B633F] whitespace-nowrap"
        >
          <UserPlus className="h-4 w-4" />
          <span>Add Customer</span>
        </button>
      </div>

      {/* Search & sort controls */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by customer name, phone, or notes..."
            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-10 text-sm text-slate-900 focus:border-[#0F7B4F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F7B4F]/20"
          />
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="customer-sort" className="text-xs font-medium text-slate-500 whitespace-nowrap">
            Sort:
          </label>
          <select
            id="customer-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-[#0F7B4F] focus:outline-none"
          >
            <option value="balance_desc">Highest Balance</option>
            <option value="balance_asc">Lowest Balance</option>
            <option value="overdue_first">Overdue First</option>
            <option value="name_asc">Name (A–Z)</option>
          </select>
        </div>
      </div>

      {/* Segmented filter tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-200/70 p-1 w-fit">
        {(
          [
            { key: "all", label: "All" },
            { key: "owes", label: "Has Balance" },
            { key: "overdue", label: "Overdue 14d+" },
            { key: "at_risk", label: "At Risk" },
          ] as Array<{ key: FilterTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilterTab(tab.key)}
            className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              filterTab === tab.key
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Customer list */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <Users className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-3 text-base font-semibold text-slate-800">
            {enrichedCustomers.length === 0
              ? "No customers added yet"
              : "No matching customers found"}
          </p>
          <p className="mt-1 text-sm text-slate-500">
            {enrichedCustomers.length === 0
              ? "Add your first customer or scan a notebook page to populate your ledger."
              : "Try clearing your search or switching the filter tab."}
          </p>
          {enrichedCustomers.length === 0 && (
            <button
              type="button"
              onClick={openAddModal}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0F7B4F] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0B633F]"
            >
              <UserPlus className="h-4 w-4" />
              <span>Add First Customer</span>
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
          {filtered.map(({ customer, assessment }) => (
            <div
              key={customer.id}
              className="flex flex-col justify-between gap-3 p-4 transition-colors hover:bg-slate-50/80 sm:flex-row sm:items-center"
            >
              <button
                type="button"
                onClick={() => onOpenCustomer(customer.id)}
                className="min-w-0 flex-1 text-left"
              >
                <div className="flex items-center gap-2">
                  <span className="truncate text-base font-semibold text-slate-900">
                    {customer.name}
                  </span>
                  {assessment.isOverdue && (
                    <span className="text-xs font-semibold text-red-700">
                      · Overdue
                    </span>
                  )}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3 w-3" />
                    {customer.phone || "No phone"}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={`font-medium ${scoreClass(assessment.score)}`}>
                    {assessment.score}
                  </span>
                  {customer.notes && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="truncate max-w-xs">{customer.notes}</span>
                    </>
                  )}
                </div>
              </button>

              <div className="flex items-center justify-between gap-3 sm:justify-end">
                <button
                  type="button"
                  onClick={() => onOpenCustomer(customer.id)}
                  className="text-right"
                >
                  <p className="font-num text-lg font-bold text-slate-900">
                    {formatPKR(assessment.currentBalance)}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {assessment.daysSinceLastPayment !== null
                      ? `Paid ${assessment.daysSinceLastPayment}d ago`
                      : "No payment yet"}
                  </p>
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditModal(customer)}
                    aria-label={`Edit ${customer.name}`}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <Edit2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(customer)}
                    aria-label={`Delete ${customer.name}`}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenCustomer(customer.id)}
                    aria-label={`Open ${customer.name} ledger`}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-400 hover:bg-[#0F7B4F]/10 hover:text-[#0F7B4F]"
                  >
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Customer Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-4 backdrop-blur-xs sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="customer-form-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 id="customer-form-title" className="text-lg font-semibold text-slate-900">
                {editingCustomer ? "Edit Customer" : "Add New Customer"}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label="Close"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              {formError && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {formError}
                </p>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Customer Name *
                </label>
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => {
                    setFormError("");
                    setNameInput(e.target.value);
                  }}
                  placeholder="e.g. Aslam Khan"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 focus:border-[#0F7B4F] focus:outline-none focus:ring-2 focus:ring-[#0F7B4F]/20"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Mobile Number (WhatsApp)
                </label>
                <input
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => {
                    setFormError("");
                    setPhoneInput(e.target.value);
                  }}
                  placeholder="0300-1234567"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 focus:border-[#0F7B4F] focus:outline-none focus:ring-2 focus:ring-[#0F7B4F]/20"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Notes (optional)
                </label>
                <textarea
                  rows={2}
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  placeholder="e.g. Tailor next door, settles every Friday"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 text-sm text-slate-900 focus:border-[#0F7B4F] focus:outline-none focus:ring-2 focus:ring-[#0F7B4F]/20"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="min-h-[44px] rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] rounded-xl bg-[#0F7B4F] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0B633F]"
                >
                  {editingCustomer ? "Save Changes" : "Add Customer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.name ?? "customer"}?`}
        description="This will remove the customer and all their ledger transactions from this browser."
        confirmLabel="Delete Customer"
        confirmTone="danger"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteCustomer(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
}
