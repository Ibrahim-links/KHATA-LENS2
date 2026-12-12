import { useMemo, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  MessageCircle,
  Plus,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Phone,
  Info,
  Wrench,
  Printer,
} from "lucide-react";
import type {
  AuditIssue,
  BehaviorAssessment,
  Customer,
  Transaction,
} from "../types";
import { formatDateShort, formatPKR, getTodayISO, parseStrictISODate } from "../lib/format";
import { ConfirmDialog } from "./ConfirmDialog";

interface CustomerDetailViewProps {
  customer: Customer;
  transactions: Transaction[];
  assessment: BehaviorAssessment;
  auditIssues: AuditIssue[];
  onBack: () => void;
  onAddTransaction: (tx: {
    customerId: string;
    date: string;
    note: string;
    credit: number;
    payment: number;
  }) => void;
  onDeleteTransaction: (txId: string) => void;
  onClearWrittenBalanceFlag: (txId: string) => void;
  onOpenReminder: (customer: Customer, assessment: BehaviorAssessment) => void;
}

export function CustomerDetailView({
  customer,
  transactions,
  assessment,
  auditIssues,
  onBack,
  onAddTransaction,
  onDeleteTransaction,
  onClearWrittenBalanceFlag,
  onOpenReminder,
}: CustomerDetailViewProps) {
  const [txType, setTxType] = useState<"credit" | "payment">("credit");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(getTodayISO());
  const [note, setNote] = useState("");
  const [formError, setFormError] = useState("");
  const [deleteTxTarget, setDeleteTxTarget] = useState<Transaction | null>(null);

  const ledgerRows = useMemo(() => {
    const sorted = [...transactions].sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.createdAt.localeCompare(b.createdAt);
    });
    let running = 0;
    return sorted.map((tx) => {
      running += tx.credit - tx.payment;
      const rowIssues = auditIssues.filter((i) => i.targetId === tx.id);
      return {
        tx,
        runningBalance: running,
        issues: rowIssues,
      };
    });
  }, [transactions, auditIssues]);

  const handleAddTx = (e: FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) {
      setFormError("Please enter a valid amount greater than Rs 0.");
      return;
    }
    if (!parseStrictISODate(date)) {
      setFormError("Please choose a valid date.");
      return;
    }

    onAddTransaction({
      customerId: customer.id,
      date,
      note:
        note.trim() ||
        (txType === "credit" ? "Udhaar goods" : "Payment received"),
      credit: txType === "credit" ? Math.round(num) : 0,
      payment: txType === "payment" ? Math.round(num) : 0,
    });

    setAmount("");
    setNote("");
    setFormError("");
  };

  const scoreTone =
    assessment.score === "Reliable"
      ? "border-emerald-200 bg-emerald-50/70 text-[#0F7B4F]"
      : assessment.score === "Watch"
        ? "border-amber-200 bg-amber-50/70 text-amber-800"
        : "border-red-200 bg-red-50/70 text-red-800";

  return (
    <div className="space-y-6">
      {/* Back + Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to customers"
            className="no-print flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              {customer.name}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Phone className="h-3.5 w-3.5" />
                {customer.phone || "No phone saved"}
              </span>
              {customer.notes && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{customer.notes}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start sm:self-center">
          <div className="text-left sm:text-right">
            <p className="text-xs font-medium text-slate-500">Current Balance</p>
            <p className="font-num text-2xl font-bold text-slate-900">
              {formatPKR(assessment.currentBalance)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="no-print flex min-h-[46px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Printer className="h-4 w-4" />
            <span>Print</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenReminder(customer, assessment)}
            className="no-print flex min-h-[46px] items-center gap-2 rounded-xl bg-[#0F7B4F] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0B633F] whitespace-nowrap"
          >
            <MessageCircle className="h-4 w-4" />
            <span>Send Reminder</span>
          </button>
        </div>
      </div>

      {/* Payment Behavior Heuristic Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-2 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                Payment Behavior:
              </h2>
              <span
                className={`inline-flex items-center rounded-lg border px-2.5 py-0.5 text-xs font-semibold ${scoreTone}`}
              >
                {assessment.score}
              </span>
            </div>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
              <Info className="h-3.5 w-3.5 shrink-0" />
              <span>
                Heuristic indicator (transparent rule-based math, not a trained ML model)
              </span>
            </p>
          </div>

          <div className="flex flex-wrap gap-4 text-xs">
            <div>
              <span className="text-slate-500">Avg. Settle: </span>
              <span className="font-num font-semibold text-slate-900">
                {assessment.averageDaysToSettle !== null
                  ? `${assessment.averageDaysToSettle} days`
                  : "—"}
              </span>
            </div>
            <div>
              <span className="text-slate-500">14d Trend: </span>
              <span className="font-semibold capitalize text-slate-900">
                {assessment.balanceTrend}
              </span>
            </div>
            <div>
              <span className="text-slate-500">Last Paid: </span>
              <span className="font-num font-semibold text-slate-900">
                {assessment.daysSinceLastPayment !== null
                  ? `${assessment.daysSinceLastPayment}d ago`
                  : "Never"}
              </span>
            </div>
          </div>
        </div>

        <ul className="mt-3 space-y-1.5 text-sm text-slate-700">
          {assessment.reasons.map((reason, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
              <span>{reason}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Add Transaction Form */}
      <section className="no-print rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold text-slate-900">
          Add Transaction
        </h2>

        <form onSubmit={handleAddTx} className="mt-3 space-y-4">
          {formError && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {formError}
            </p>
          )}

          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 sm:w-80">
            <button
              type="button"
              onClick={() => setTxType("credit")}
              className={`min-h-[42px] rounded-lg text-sm font-semibold transition-colors ${
                txType === "credit"
                  ? "bg-white text-amber-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Udhaar Given (+)
            </button>
            <button
              type="button"
              onClick={() => setTxType("payment")}
              className={`min-h-[42px] rounded-lg text-sm font-semibold transition-colors ${
                txType === "payment"
                  ? "bg-white text-[#0F7B4F] shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Payment Received (−)
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-slate-600">
                Amount (Rs)
              </label>
              <input
                type="number"
                min="1"
                step="1"
                value={amount}
                onChange={(e) => {
                  setFormError("");
                  setAmount(e.target.value);
                }}
                placeholder="e.g. 500"
                className="font-num mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 focus:border-[#0F7B4F] focus:outline-none focus:ring-2 focus:ring-[#0F7B4F]/20"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-slate-600">
                Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => {
                  setFormError("");
                  setDate(e.target.value);
                }}
                className="font-num mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#0F7B4F] focus:outline-none focus:ring-2 focus:ring-[#0F7B4F]/20"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-xs font-medium text-slate-600">
                Item / Note
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={
                  txType === "credit"
                    ? "e.g. Atta 10kg + Sugar"
                    : "e.g. Cash or Easypaisa"
                }
                className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 focus:border-[#0F7B4F] focus:outline-none focus:ring-2 focus:ring-[#0F7B4F]/20"
              />
            </div>

            <div className="flex items-end sm:col-span-2">
              <button
                type="submit"
                className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#0F7B4F] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B633F] whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                <span>Save</span>
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* Customer Ledger Audit Banner if issues exist */}
      {auditIssues.length > 0 && (
        <div className="rounded-2xl border border-red-200 bg-red-50/70 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-red-800">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              {auditIssues.length} audit flag{auditIssues.length === 1 ? "" : "s"} found in{" "}
              {customer.name}&apos;s ledger
            </span>
          </div>
          <ul className="mt-2 space-y-1 text-xs text-red-700">
            {auditIssues.map((issue) => (
              <li key={issue.id}>• {issue.message}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Full Ledger Table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Full Ledger History
            </h2>
            <p className="text-xs text-slate-500">
              {ledgerRows.length} entries · Total credit {formatPKR(assessment.totalCredit)} ·
              Total paid {formatPKR(assessment.totalPaid)}
            </p>
          </div>
          {auditIssues.length === 0 && ledgerRows.length > 0 && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0F7B4F]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Math verified
            </span>
          )}
        </div>

        {ledgerRows.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">
            No transactions recorded for {customer.name} yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Item / Note</th>
                  <th className="px-4 py-3 text-right">Credit Given</th>
                  <th className="px-4 py-3 text-right">Payment Recd</th>
                  <th className="px-4 py-3 text-right">Running Balance</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ledgerRows.map(({ tx, runningBalance, issues }) => {
                  const hasError = issues.length > 0;
                  const hasMathMismatch = issues.some((i) => i.type === "math_mismatch");
                  return (
                    <tr
                      key={tx.id}
                      className={hasError ? "bg-red-50/60" : "hover:bg-slate-50/70"}
                    >
                      <td className="font-num px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                        {formatDateShort(tx.date)}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{tx.note}</p>
                        {tx.writtenBalance !== null && tx.writtenBalance !== undefined && (
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            Notebook written balance:{" "}
                            <span className="font-num font-semibold">
                              {formatPKR(tx.writtenBalance)}
                            </span>
                          </p>
                        )}
                        {issues.map((iss) => (
                          <p
                            key={iss.id}
                            className="mt-1 flex items-center gap-1 text-xs font-medium text-red-700"
                          >
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            <span>{iss.message}</span>
                          </p>
                        ))}
                      </td>
                      <td className="font-num px-4 py-3 text-right font-medium text-amber-700 whitespace-nowrap">
                        {tx.credit > 0 ? formatPKR(tx.credit) : "—"}
                      </td>
                      <td className="font-num px-4 py-3 text-right font-medium text-[#0F7B4F] whitespace-nowrap">
                        {tx.payment > 0 ? formatPKR(tx.payment) : "—"}
                      </td>
                      <td className="font-num px-4 py-3 text-right font-bold text-slate-900 whitespace-nowrap">
                        {formatPKR(runningBalance)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {hasMathMismatch && (
                            <button
                              type="button"
                              onClick={() => onClearWrittenBalanceFlag(tx.id)}
                              title="Accept computed balance"
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              <Wrench className="h-3 w-3" />
                              <span>Accept Math</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setDeleteTxTarget(tx)}
                            aria-label="Delete entry"
                            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-400 hover:bg-red-100 hover:text-red-700"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(deleteTxTarget)}
        title="Delete ledger entry?"
        description={`Remove "${deleteTxTarget?.note}" (${formatPKR(
          (deleteTxTarget?.credit || 0) + (deleteTxTarget?.payment || 0)
        )}) from ${customer.name}'s history?`}
        confirmLabel="Delete Entry"
        confirmTone="danger"
        onCancel={() => setDeleteTxTarget(null)}
        onConfirm={() => {
          if (deleteTxTarget) {
            onDeleteTransaction(deleteTxTarget.id);
            setDeleteTxTarget(null);
          }
        }}
      />
    </div>
  );
}
