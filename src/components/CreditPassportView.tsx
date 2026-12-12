import { useMemo, useState } from "react";
import { Printer, ShieldCheck, Eye, EyeOff } from "lucide-react";
import type { ShopSettings, Transaction } from "../types";
import type { EnrichedCustomer } from "./DashboardView";
import { formatDateShort, formatPKR, getTodayISO } from "../lib/format";

interface CreditPassportViewProps {
  settings: ShopSettings;
  transactions: Transaction[];
  enrichedCustomers: EnrichedCustomer[];
}

export function CreditPassportView({
  settings,
  transactions,
  enrichedCustomers,
}: CreditPassportViewProps) {
  const [maskNames, setMaskNames] = useState(false);

  const summary = useMemo(() => {
    const totalCreditGiven = transactions.reduce((s, t) => s + t.credit, 0);
    const totalCollected = transactions.reduce((s, t) => s + t.payment, 0);
    const totalOutstanding = enrichedCustomers.reduce(
      (s, c) => s + Math.max(0, c.assessment.currentBalance),
      0
    );

    const recoveryRate =
      totalCreditGiven > 0
        ? Math.min(100, Math.round((totalCollected / totalCreditGiven) * 100))
        : 0;

    const settledValues = enrichedCustomers
      .map((c) => c.assessment.averageDaysToSettle)
      .filter((v): v is number => v !== null);

    const avgDaysToPay =
      settledValues.length > 0
        ? Math.round(
            settledValues.reduce((a, b) => a + b, 0) / settledValues.length
          )
        : null;

    const topCustomers = [...enrichedCustomers]
      .sort((a, b) => b.assessment.totalCredit - a.assessment.totalCredit)
      .slice(0, 6);

    return {
      totalCreditGiven,
      totalCollected,
      totalOutstanding,
      recoveryRate,
      avgDaysToPay,
      topCustomers,
    };
  }, [transactions, enrichedCustomers]);

  const formatCustomerLabel = (name: string, index: number) => {
    if (!maskNames) return name;
    const parts = name.trim().split(" ");
    const initial = parts[0]?.[0]?.toUpperCase() || "C";
    return `Customer ${initial}. #${index + 1}`;
  };

  return (
    <div className="space-y-5">
      {/* Screen controls (hidden in print) */}
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Credit Passport
          </h1>
          <p className="text-sm text-slate-500">
            Printable one-page creditworthiness summary for suppliers and lenders
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMaskNames((v) => !v)}
            className="flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {maskNames ? (
              <Eye className="h-4 w-4" />
            ) : (
              <EyeOff className="h-4 w-4" />
            )}
            <span>{maskNames ? "Show Full Names" : "Mask Customer Names"}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0F7B4F] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0B633F]"
          >
            <Printer className="h-4 w-4" />
            <span>Print / Save PDF</span>
          </button>
        </div>
      </div>

      {/* Printable One-Page Sheet */}
      <article className="print-only-container mx-auto max-w-4xl rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
        <header className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-start">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0F7B4F]">
              <ShieldCheck className="h-4 w-4" />
              <span>KhataLens Merchant Credit Passport</span>
            </div>
            <h2 className="mt-2 font-display text-2xl font-bold text-slate-900">
              {settings.shopName}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {settings.ownerName} · {settings.shopType} · {settings.city}
              {settings.phone ? ` · ${settings.phone}` : ""}
            </p>
          </div>

          <div className="text-left sm:text-right">
            <p className="text-xs text-slate-500">Statement Date</p>
            <p className="font-num text-sm font-semibold text-slate-900">
              {formatDateShort(getTodayISO())}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {enrichedCustomers.length} active credit accounts
            </p>
          </div>
        </header>

        {/* Key Metrics */}
        <section className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 p-4">
            <p className="text-xs font-medium text-slate-500">
              Total Credit Given
            </p>
            <p className="font-num mt-1.5 text-xl font-bold text-slate-900">
              {formatPKR(summary.totalCreditGiven)}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 p-4">
            <p className="text-xs font-medium text-slate-500">
              Recovery Rate
            </p>
            <p className="font-num mt-1.5 text-xl font-bold text-[#0F7B4F]">
              {summary.recoveryRate}%
            </p>
            <p className="font-num mt-0.5 text-[11px] text-slate-500">
              {formatPKR(summary.totalCollected)} collected
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 p-4">
            <p className="text-xs font-medium text-slate-500">
              Avg. Days to Pay
            </p>
            <p className="font-num mt-1.5 text-xl font-bold text-slate-900">
              {summary.avgDaysToPay !== null
                ? `${summary.avgDaysToPay} days`
                : "—"}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 p-4">
            <p className="text-xs font-medium text-slate-500">
              Current Receivable
            </p>
            <p className="font-num mt-1.5 text-xl font-bold text-slate-900">
              {formatPKR(summary.totalOutstanding)}
            </p>
          </div>
        </section>

        {/* Top Customers Table */}
        <section className="mt-7">
          <h3 className="text-sm font-semibold text-slate-900">
            Top Credit Customers by Volume
          </h3>
          {summary.topCustomers.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">
              No customer credit history recorded yet.
            </p>
          ) : (
            <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">Customer</th>
                    <th className="px-4 py-2.5 text-right">Total Credit</th>
                    <th className="px-4 py-2.5 text-right">Total Paid</th>
                    <th className="px-4 py-2.5 text-right">Open Balance</th>
                    <th className="px-4 py-2.5 text-right">Heuristic Standing</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {summary.topCustomers.map(({ customer, assessment }, idx) => (
                    <tr key={customer.id}>
                      <td className="px-4 py-2.5 font-medium text-slate-900">
                        {formatCustomerLabel(customer.name, idx)}
                      </td>
                      <td className="font-num px-4 py-2.5 text-right text-slate-700">
                        {formatPKR(assessment.totalCredit)}
                      </td>
                      <td className="font-num px-4 py-2.5 text-right text-[#0F7B4F]">
                        {formatPKR(assessment.totalPaid)}
                      </td>
                      <td className="font-num px-4 py-2.5 text-right font-semibold text-slate-900">
                        {formatPKR(assessment.currentBalance)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-medium text-slate-700">
                        {assessment.score}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Consent & Methodology Footer */}
        <footer className="mt-8 border-t border-slate-200 pt-4 text-xs leading-relaxed text-slate-500">
          <p className="font-medium text-slate-700">
            Consent & Disclosure Notice: This Credit Passport and all underlying
            ledger figures are generated and displayed with the shopkeeper&apos;s
            explicit consent for credit assessment or supplier onboarding.
          </p>
          <p className="mt-1">
            Behavior standings (Reliable / Watch / At Risk) are transparent
            rule-based heuristics computed from recorded credit dates, payment
            intervals, and balance trends.
          </p>
        </footer>
      </article>
    </div>
  );
}
