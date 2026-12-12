import { useEffect, useMemo, useState } from "react";
import {
  LayoutDashboard,
  Users,
  Camera,
  Mic,
  FileBadge,
  BookOpen,
  Store,
  HelpCircle,
} from "lucide-react";
import type {
  AppView,
  BehaviorAssessment,
  Customer,
  EditableReviewRow,
  ShopSettings,
  Transaction,
} from "./types";
import {
  clearAllLedgerData,
  loadCustomers,
  loadSettings,
  loadTransactions,
  saveCustomers,
  saveSettings,
  saveTransactions,
} from "./lib/storage";
import { createDemoDataset } from "./lib/demoData";
import { generateId, getTodayISO } from "./lib/format";
import { normalizeName } from "./lib/nameMatcher";
import { assessCustomerBehavior } from "./lib/scoring";
import { auditSavedLedger } from "./lib/auditor";
import { ToastContainer, type ToastItem } from "./components/Toast";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { ShopSettingsModal } from "./components/ShopSettingsModal";
import { OnboardingView } from "./components/OnboardingView";
import { DashboardView, type EnrichedCustomer } from "./components/DashboardView";
import { CustomersView } from "./components/CustomersView";
import { CustomerDetailView } from "./components/CustomerDetailView";
import { ScanNotebookView } from "./components/ScanNotebookView";
import { QuickAddView } from "./components/QuickAddView";
import { CreditPassportView } from "./components/CreditPassportView";
import { ReminderModal } from "./components/ReminderModal";
import { PWAInstallButton } from "./components/PWAInstallButton";
import { OfflineBanner } from "./components/OfflineBanner";

export default function App() {
  const [settings, setSettings] = useState<ShopSettings>(() => loadSettings());
  const [customers, setCustomers] = useState<Customer[]>(() => loadCustomers());
  const [transactions, setTransactions] = useState<Transaction[]>(() =>
    loadTransactions()
  );

  const [view, setView] = useState<AppView>("dashboard");
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(
    null
  );
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [shopModalOpen, setShopModalOpen] = useState(false);
  const [reminderState, setReminderState] = useState<{
    open: boolean;
    customer: Customer | null;
    assessment: BehaviorAssessment | null;
  }>({ open: false, customer: null, assessment: null });

  // Sync state to localStorage
  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveCustomers(customers);
  }, [customers]);

  useEffect(() => {
    saveTransactions(transactions);
  }, [transactions]);

  const addToast = (type: ToastItem["type"], message: string) => {
    const id = generateId("toast");
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const enrichedCustomers = useMemo<EnrichedCustomer[]>(() => {
    const today = getTodayISO();
    const txByCustomer = new Map<string, Transaction[]>();
    for (const tx of transactions) {
      const list = txByCustomer.get(tx.customerId) ?? [];
      list.push(tx);
      txByCustomer.set(tx.customerId, list);
    }

    return customers.map((customer) => {
      const list = txByCustomer.get(customer.id) ?? [];
      const assessment = assessCustomerBehavior(customer, list, today);
      const lastActivityDate =
        list.length > 0
          ? [...list].sort((a, b) => b.date.localeCompare(a.date))[0].date
          : null;
      return { customer, assessment, lastActivityDate };
    });
  }, [customers, transactions]);

  const auditReport = useMemo(
    () => auditSavedLedger(customers, transactions),
    [customers, transactions]
  );

  // Onboarding handlers
  const handleStartWithDemo = (shopName: string) => {
    const demo = createDemoDataset();
    setCustomers(demo.customers);
    setTransactions(demo.transactions);
    setSettings({
      ...settings,
      ...demo.settings,
      shopName,
      hasCompletedOnboarding: true,
    });
    setView("dashboard");
    addToast(
      "success",
      "Loaded 8 demo customers & 42 transactions (with 3 audit flags to inspect)."
    );
  };

  const handleStartEmpty = (shopName: string) => {
    setSettings({
      ...settings,
      shopName,
      hasCompletedOnboarding: true,
    });
    setView("dashboard");
    addToast("success", "Shop created. Scan a notebook page or add your first customer.");
  };

  const handleLoadDemo = () => {
    const demo = createDemoDataset();
    setCustomers(demo.customers);
    setTransactions(demo.transactions);
    addToast(
      "success",
      "Demo data loaded: 8 customers, 42 transactions, and 3 sample audit issues."
    );
  };

  const handleConfirmReset = () => {
    clearAllLedgerData();
    setCustomers([]);
    setTransactions([]);
    setSelectedCustomerId(null);
    setResetConfirmOpen(false);
    setView("dashboard");
    addToast("info", "All customers and transactions have been reset.");
  };

  // Customer CRUD
  const handleAddCustomer = (data: {
    name: string;
    phone: string;
    notes: string;
  }) => {
    const created: Customer = {
      id: generateId("cust"),
      name: data.name,
      phone: data.phone,
      notes: data.notes,
      createdAt: getTodayISO(),
    };
    setCustomers((prev) => [created, ...prev]);
    addToast("success", `Added customer "${created.name}".`);
  };

  const handleUpdateCustomer = (
    id: string,
    data: { name: string; phone: string; notes: string }
  ) => {
    setCustomers((prev) =>
      prev.map((c) => (c.id === id ? { ...c, ...data } : c))
    );
    addToast("success", `Updated "${data.name}".`);
  };

  const handleDeleteCustomer = (id: string) => {
    const target = customers.find((c) => c.id === id);
    setCustomers((prev) => prev.filter((c) => c.id !== id));
    setTransactions((prev) => prev.filter((t) => t.customerId !== id));
    if (selectedCustomerId === id) {
      setSelectedCustomerId(null);
      setView("customers");
    }
    addToast("info", `Deleted ${target?.name ?? "customer"} and their ledger.`);
  };

  // Transaction CRUD
  const handleAddTransaction = (tx: {
    customerId: string;
    date: string;
    note: string;
    credit: number;
    payment: number;
  }) => {
    const created: Transaction = {
      id: generateId("tx"),
      customerId: tx.customerId,
      date: tx.date,
      note: tx.note,
      credit: tx.credit,
      payment: tx.payment,
      source: "manual",
      createdAt: new Date().toISOString(),
    };
    setTransactions((prev) => [...prev, created]);
    addToast("success", "Transaction saved to ledger.");
  };

  const handleDeleteTransaction = (txId: string) => {
    setTransactions((prev) => prev.filter((t) => t.id !== txId));
    addToast("info", "Transaction removed.");
  };

  const handleClearWrittenBalanceFlag = (txId: string) => {
    setTransactions((prev) =>
      prev.map((t) => (t.id === txId ? { ...t, writtenBalance: null } : t))
    );
    addToast("success", "Accepted computed balance and cleared math mismatch flag.");
  };

  // Import from Scan or Quick Add
  const handleImportRows = (
    rows: EditableReviewRow[],
    source: "scan" | "quick_add"
  ) => {
    const updatedCustomers = [...customers];
    const normMap = new Map<string, Customer>();
    for (const c of updatedCustomers) {
      normMap.set(normalizeName(c.name), c);
    }

    const newTransactions: Transaction[] = [];
    let newCustomerCount = 0;

    rows.forEach((row, idx) => {
      let customerId: string | null = null;
      if (
        (row.match.status === "exact" || row.match.userConfirmed) &&
        row.match.matchedCustomerId
      ) {
        customerId = row.match.matchedCustomerId;
      } else {
        const norm = normalizeName(row.customerName);
        const existingInBatch = normMap.get(norm);
        if (existingInBatch) {
          customerId = existingInBatch.id;
        } else {
          const created: Customer = {
            id: generateId("cust"),
            name: row.customerName.trim(),
            phone: "",
            notes: source === "scan" ? "Added from notebook scan" : "Added via Quick Add",
            createdAt: getTodayISO(),
          };
          updatedCustomers.push(created);
          normMap.set(norm, created);
          customerId = created.id;
          newCustomerCount++;
        }
      }

      const credit = Math.max(0, Math.round(Number(row.creditAmount) || 0));
      const payment = Math.max(0, Math.round(Number(row.paymentAmount) || 0));
      const writtenBal =
        row.writtenRunningBalance.trim() !== "" &&
        Number.isFinite(Number(row.writtenRunningBalance))
          ? Math.round(Number(row.writtenRunningBalance))
          : null;

      newTransactions.push({
        id: generateId("tx"),
        customerId,
        date: row.date || getTodayISO(),
        note:
          row.itemNote.trim() ||
          (credit > 0 ? "Udhaar entry" : "Payment received"),
        credit,
        payment,
        writtenBalance: writtenBal,
        source,
        createdAt: new Date(Date.now() + idx).toISOString(),
      });
    });

    setCustomers(updatedCustomers);
    setTransactions((prev) => [...prev, ...newTransactions]);
    setView("dashboard");
    addToast(
      "success",
      `Imported ${newTransactions.length} entr${
        newTransactions.length === 1 ? "y" : "ies"
      }${
        newCustomerCount > 0
          ? ` and created ${newCustomerCount} new customer${
              newCustomerCount === 1 ? "" : "s"
            }`
          : ""
      }.`
    );
  };

  const openCustomerDetail = (customerId: string) => {
    setSelectedCustomerId(customerId);
    setView("customer_detail");
  };

  const openReminder = (customer: Customer, assessment: BehaviorAssessment) => {
    setReminderState({ open: true, customer, assessment });
  };

  if (!settings.hasCompletedOnboarding) {
    return (
      <>
        <OnboardingView
          settings={settings}
          onStartDemo={handleStartWithDemo}
          onStartEmpty={handleStartEmpty}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const navItems: Array<{
    key: AppView;
    label: string;
    mobileLabel: string;
    icon: typeof LayoutDashboard;
  }> = [
    {
      key: "dashboard",
      label: "Dashboard",
      mobileLabel: "Home",
      icon: LayoutDashboard,
    },
    {
      key: "customers",
      label: "Customers",
      mobileLabel: "Customers",
      icon: Users,
    },
    {
      key: "scan",
      label: "Scan Khata",
      mobileLabel: "Scan",
      icon: Camera,
    },
    {
      key: "quick_add",
      label: "Quick Add",
      mobileLabel: "Quick Add",
      icon: Mic,
    },
    {
      key: "passport",
      label: "Credit Passport",
      mobileLabel: "Passport",
      icon: FileBadge,
    },
  ];

  const activeNavKey: AppView =
    view === "customer_detail" ? "customers" : view;

  const selectedEnriched = enrichedCustomers.find(
    (e) => e.customer.id === selectedCustomerId
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 lg:flex">
      {/* Desktop Left Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-slate-200 lg:bg-white">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-100 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F7B4F] text-white">
            <BookOpen className="h-5 w-5" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-slate-900">
            KhataLens
          </span>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 space-y-1 p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeNavKey === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setView(item.key)}
                className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                  active
                    ? "bg-[#0F7B4F]/10 text-[#0F7B4F]"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <Icon className="h-4.5 w-4.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-100 p-3 space-y-2">
          <button
            type="button"
            onClick={() => setShopModalOpen(true)}
            className="flex min-h-[44px] w-full items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left hover:bg-slate-100"
          >
            <Store className="h-4 w-4 shrink-0 text-[#0F7B4F]" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-900">
                {settings.shopName}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {settings.city} · Edit shop profile
              </p>
            </div>
          </button>

          <PWAInstallButton />

          <button
            type="button"
            onClick={() =>
              setSettings({ ...settings, hasCompletedOnboarding: false })
            }
            className="flex min-h-[38px] w-full items-center gap-2 rounded-xl px-3 text-xs font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-800"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span>How KhataLens works</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Bar (non-sticky so sticky cap stays < 10%) */}
        <header className="no-print flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
          <button
            type="button"
            onClick={() => setView("dashboard")}
            className="flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F7B4F] text-white">
              <BookOpen className="h-4 w-4" />
            </div>
            <span className="font-display text-base font-bold text-slate-900">
              KhataLens
            </span>
          </button>

          <div className="flex items-center gap-2">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => setShopModalOpen(true)}
              className="flex min-h-[40px] max-w-[150px] items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700"
            >
              <Store className="h-3.5 w-3.5 shrink-0 text-[#0F7B4F]" />
              <span className="truncate">{settings.shopName}</span>
            </button>
          </div>
        </header>

        <OfflineBanner />

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-24 sm:px-6 lg:py-8">
          {view === "dashboard" && (
            <DashboardView
              customers={customers}
              transactions={transactions}
              enrichedCustomers={enrichedCustomers}
              auditReport={auditReport}
              onOpenCustomer={openCustomerDetail}
              onOpenReminder={openReminder}
              onNavigate={(v) => setView(v)}
              onLoadDemo={handleLoadDemo}
              onRequestReset={() => setResetConfirmOpen(true)}
            />
          )}

          {view === "customers" && (
            <CustomersView
              enrichedCustomers={enrichedCustomers}
              onOpenCustomer={openCustomerDetail}
              onAddCustomer={handleAddCustomer}
              onUpdateCustomer={handleUpdateCustomer}
              onDeleteCustomer={handleDeleteCustomer}
            />
          )}

          {view === "customer_detail" && selectedEnriched && (
            <CustomerDetailView
              customer={selectedEnriched.customer}
              transactions={transactions.filter(
                (t) => t.customerId === selectedEnriched.customer.id
              )}
              assessment={selectedEnriched.assessment}
              auditIssues={auditReport.issues.filter((issue) =>
                transactions.some(
                  (t) =>
                    t.id === issue.targetId &&
                    t.customerId === selectedEnriched.customer.id
                )
              )}
              onBack={() => setView("customers")}
              onAddTransaction={handleAddTransaction}
              onDeleteTransaction={handleDeleteTransaction}
              onClearWrittenBalanceFlag={handleClearWrittenBalanceFlag}
              onOpenReminder={openReminder}
            />
          )}

          {view === "scan" && (
            <ScanNotebookView
              customers={customers}
              transactions={transactions}
              onImportRows={handleImportRows}
              onToast={addToast}
            />
          )}

          {view === "quick_add" && (
            <QuickAddView
              customers={customers}
              transactions={transactions}
              onImportRows={handleImportRows}
              onToast={addToast}
            />
          )}

          {view === "passport" && (
            <CreditPassportView
              settings={settings}
              transactions={transactions}
              enrichedCustomers={enrichedCustomers}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (single fixed bar, 64px height < 10% viewport) */}
      <nav
        aria-label="Mobile navigation"
        className="no-print fixed right-0 bottom-0 left-0 z-40 grid h-16 grid-cols-5 border-t border-slate-200 bg-white/95 backdrop-blur-md lg:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeNavKey === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setView(item.key)}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                active ? "text-[#0F7B4F]" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="truncate">{item.mobileLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals & Toasts */}
      <ConfirmDialog
        open={resetConfirmOpen}
        title="Reset all ledger data?"
        description="This will clear all customers and transactions from this browser. You can reload demo data anytime."
        confirmLabel="Reset Ledger"
        confirmTone="danger"
        onCancel={() => setResetConfirmOpen(false)}
        onConfirm={handleConfirmReset}
      />

      <ShopSettingsModal
        open={shopModalOpen}
        settings={settings}
        customers={customers}
        transactions={transactions}
        onSave={(updated) => {
          setSettings(updated);
          addToast("success", "Shop profile saved.");
        }}
        onRestoreBackup={(payload) => {
          setCustomers(payload.customers);
          setTransactions(payload.transactions);
          if (payload.settings) {
            setSettings({
              ...settings,
              ...payload.settings,
              hasCompletedOnboarding: true,
            });
          }
          addToast(
            "success",
            `Restored ${payload.customers.length} customers and ${payload.transactions.length} transactions.`
          );
        }}
        onToast={addToast}
        onClose={() => setShopModalOpen(false)}
      />

      <ReminderModal
        open={reminderState.open}
        customer={reminderState.customer}
        assessment={reminderState.assessment}
        settings={settings}
        onClose={() =>
          setReminderState({ open: false, customer: null, assessment: null })
        }
        onToast={addToast}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
