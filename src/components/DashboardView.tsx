import { useMemo, useState } from "react";
import {
  Camera,
  Mic,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  MessageCircle,
  Users,
  TrendingUp,
  ChevronDown,
  ChevronUp,
  Database,
  RotateCcw,
} from "lucide-react";
import type {
  AuditReport,
  BehaviorAssessment,
  Customer,
  Transaction,
} from "../types";
import { formatPKR, offsetDaysISO } from "../lib/format";
import { CashflowChart } from "./CashflowChart";

export interface EnrichedCustomer {
  customer: Customer;
  assessment: BehaviorAssessment;
  lastActivityDate: string | null;
}

interface DashboardViewProps {
  customers: Customer[];
  transactions: Transaction[];
  enrichedCustomers: EnrichedCustomer[];
  auditReport: AuditReport;
  onOpenCustomer: (customerId: string) => void;
  onOpenReminder: (customer: Customer, assessment: BehaviorAssessment) => void;
  onNavigate: (view: "customers" | "scan" | "quick_add" | "passport") => void;
  onLoadDemo: () => void;
  onRequestReset: () => void;
}

export function DashboardView({
  customers,
  transactions,
  enrichedCustomers,
  auditReport,
  onOpenCustomer,
  onOpenReminder,
  onNavigate,
  onLoadDemo,
  onRequestReset,
}: DashboardViewProps) {
  const [showAuditDetails, setShowAuditDetails] = useState(false);

  const metrics = useMemo(() => {
    const totalOutstanding = enrichedCustomers.reduce(
      (sum, item) => sum + Math.max(0, item.assessment.currentBalance),
      0
    );
    const activeDebtors = enrichedCustomers.filter(
      (item) => item.assessment.currentBalance > 0
    ).length;

    const sevenDaysAgo = offsetDaysISO(-6);
    const collectedThisWeek = transactions
      .filter((tx) => tx.date >= sevenDaysAgo && tx.payment > 0)
      .reduce((sum, tx) => sum + tx.payment, 0);

    const creditThisWeek = transactions
      .filter((tx) => tx.date >= sevenDaysAgo && tx.credit > 0)
      .reduce((sum, tx) => sum + tx.credit, 0);

    return {
      totalOutstanding,
      activeDebtors,
      collectedThisWeek,
      creditThisWeek,
    };
  }, [enrichedCustomers, transactions]);

  const top5Debtors = useMemo(() => {
    return [...enrichedCustomers]
      .filter((item) => item.assessment.currentBalance > 0)
      .sort((a, b) => b.assessment.currentBalance - a.assessment.currentBalance)
      .slice(0, 5);
  }, [enrichedCustomers]);

  const overdueList = useMemo(() => {
    return [...enrichedCustomers]
      .filter((item) => item.assessment.isOverdue)
      .sort((a, b) => {
        const daysA = a.assessment.daysSinceLastPayment ?? 999;
        const daysB = b.assessment.daysSinceLastPayment ?? 999;
        return daysB - daysA;
      });
  }, [enrichedCustomers]);

  const scoreTextClass = (score: BehaviorAssessment["score"]) => {
    if (score === "Reliable") return "text-[#0F7B4F]";
    if (score === "Watch") return "text-amber-700";
    return "text-red-700";
  };

  if (customers.length === 0 && transactions.length === 0) {
    return (
      <div className="space-y-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0F7B4F]/10 text-[#0F7B4F]">
            <Users className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold text-slate-900">
            Your digital khata is ready
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">
            Scan a page from your paper notebook, speak an entry in Quick Add, or load
            the sample Pakistani shop data to explore all features.
          </p>
          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => onNavigate("scan")}
              className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#0F7B4F] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0B633F]"
            >
              <Camera className="h-4 w-4" />
              <span>Scan Notebook Page</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate("quick_add")}
              className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Mic className="h-4 w-4" />
              <span>Quick Add (Voice / Text)</span>
            </button>
            <button
              type="button"
              onClick={onLoadDemo}
              className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Database className="h-4 w-4" />
              <span>Load Demo Data</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Action toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Business Overview
          </h1>
          <p className="text-sm text-slate-500">
            {customers.length} customers · {transactions.length} recorded entries
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate("scan")}
            className="flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0F7B4F] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B633F] whitespace-nowrap"
          >
            <Camera className="h-4 w-4" />
            <span>Scan Notebook</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate("quick_add")}
            className="flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Mic className="h-4 w-4 text-[#0F7B4F]" />
            <span>Quick Add</span>
          </button>
          <button
            type="button"
            onClick={onLoadDemo}
            className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap"
          >
            <Database className="h-3.5 w-3.5" />
            <span>Load Demo Data</span>
          </button>
          <button
            type="button"
            onClick={onRequestReset}
            className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-red-600 hover:bg-red-50 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* 4-column KPI strip */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Total Outstanding</p>
          <p className="font-num mt-2 text-2xl font-bold text-slate-900 sm:text-[26px]">
            {formatPKR(metrics.totalOutstanding)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Across {metrics.activeDebtors} active credit accounts
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Collected This Week</p>
          <p className="font-num mt-2 text-2xl font-bold text-[#0F7B4F] sm:text-[26px]">
            {formatPKR(metrics.collectedThisWeek)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {formatPKR(metrics.creditThisWeek)} new credit last 7d
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Customers</p>
          <p className="font-num mt-2 text-2xl font-bold text-slate-900 sm:text-[26px]">
            {customers.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {overdueList.length} overdue (14+ days)
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAuditDetails((prev) => !prev)}
          className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition-colors sm:p-5 ${
            auditReport.issueCount > 0
              ? "border-red-200 bg-red-50/60 hover:bg-red-50"
              : "border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50"
          }`}
        >
          <div className="flex w-full items-center justify-between">
            <span className="text-xs font-medium text-slate-600">Ledger Auditor</span>
            {auditReport.issueCount > 0 ? (
              <AlertTriangle className="h-4 w-4 text-red-600" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-[#0F7B4F]" />
            )}
          </div>
          <p
            className={`font-num mt-2 text-xl font-bold sm:text-2xl ${
              auditReport.issueCount > 0 ? "text-red-700" : "text-[#0F7B4F]"
            }`}
          >
            {auditReport.issueCount > 0
              ? `${auditReport.issueCount} Issue${auditReport.issueCount === 1 ? "" : "s"}`
              : "All Clear"}
          </p>
          <div className="mt-1 flex w-full items-center justify-between text-xs text-slate-600">
            <span>
              {auditReport.issueCount > 0
                ? `${formatPKR(auditReport.totalAmountAtRisk)} at risk`
                : "Math & dates verified"}
            </span>
            {auditReport.issueCount > 0 &&
              (showAuditDetails ? (
                <ChevronUp className="h-4 w-4 shrink-0" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0" />
              ))}
          </div>
        </button>
      </div>

      {/* Expandable Auditor Report */}
      {showAuditDetails && auditReport.issueCount > 0 && (
        <div className="rounded-2xl border border-red-200 bg-white p-5">
          <div className="flex flex-col gap-1 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-red-800">
                Ledger Audit Report: {auditReport.summaryText}
              </h2>
              <p className="text-xs text-slate-500">
                Tap any flagged customer to inspect and fix the entry in their ledger.
              </p>
            </div>
          </div>
          <ul className="divide-y divide-slate-100">
            {auditReport.issues.map((issue) => {
              const matchingTx = transactions.find((t) => t.id === issue.targetId);
              return (
                <li
                  key={issue.id}
                  className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-red-700">
                      <span>
                        {issue.type === "math_mismatch"
                          ? "Running Balance Mismatch"
                          : issue.type === "duplicate"
                            ? "Duplicate Entry"
                            : "Date Error"}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-num">{formatPKR(issue.amountAtRisk)} at risk</span>
                    </div>
                    <p className="text-sm text-slate-700">{issue.message}</p>
                  </div>
                  {matchingTx && (
                    <button
                      type="button"
                      onClick={() => onOpenCustomer(matchingTx.customerId)}
                      className="flex min-h-[40px] shrink-0 items-center gap-1.5 self-start rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:self-center whitespace-nowrap"
                    >
                      <span>Review Ledger</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* 30-day chart */}
      <CashflowChart transactions={transactions} />

      {/* Two-column lists: Top 5 Debtors + Overdue List */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Top 5 Customers Who Owe Most */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Top 5 Balances Owed
              </h2>
              <p className="text-xs text-slate-500">
                Highest outstanding udhaar accounts
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("customers")}
              className="min-h-[40px] px-2 text-xs font-semibold text-[#0F7B4F] hover:underline whitespace-nowrap"
            >
              View All
            </button>
          </div>

          {top5Debtors.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No outstanding balances right now.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {top5Debtors.map(({ customer, assessment }) => (
                <button
                  key={customer.id}
                  type="button"
                  onClick={() => onOpenCustomer(customer.id)}
                  className="flex min-h-[60px] w-full items-center justify-between gap-3 py-3 text-left transition-colors hover:bg-slate-50"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {customer.name}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      <span className={`font-medium ${scoreTextClass(assessment.score)}`}>
                        {assessment.score}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {assessment.daysSinceLastPayment !== null
                          ? `Last paid ${assessment.daysSinceLastPayment}d ago`
                          : "No payment yet"}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-num text-sm font-bold text-slate-900">
                      {formatPKR(assessment.currentBalance)}
                    </span>
                    <ArrowRight className="h-4 w-4 text-slate-400" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Overdue List (14+ days) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Overdue Accounts (14+ Days)
              </h2>
              <p className="text-xs text-slate-500">
                Customers with open balance and no payment in 14 or more days
              </p>
            </div>
            <span className="font-num text-xs font-semibold text-red-700">
              {overdueList.length} due
            </span>
          </div>

          {overdueList.length === 0 ? (
            <div className="py-8 text-center">
              <CheckCircle2 className="mx-auto h-7 w-7 text-[#0F7B4F]" />
              <p className="mt-2 text-sm font-medium text-slate-700">
                No overdue customers right now
              </p>
              <p className="text-xs text-slate-500">
                Everyone with a balance has paid within the last 14 days.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {overdueList.map(({ customer, assessment }) => (
                <div
                  key={customer.id}
                  className="flex min-h-[64px] items-center justify-between gap-3 py-3"
                >
                  <button
                    type="button"
                    onClick={() => onOpenCustomer(customer.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-sm font-semibold text-slate-900 hover:text-[#0F7B4F]">
                      {customer.name}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      <span className="font-medium text-red-700">
                        {assessment.daysSinceLastPayment !== null
                          ? `${assessment.daysSinceLastPayment}d since payment`
                          : "Never paid"}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-num font-semibold text-slate-800">
                        {formatPKR(assessment.currentBalance)}
                      </span>
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenReminder(customer, assessment)}
                    className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-[#0F7B4F]/25 bg-[#0F7B4F]/8 px-3.5 py-2 text-xs font-semibold text-[#0F7B4F] hover:bg-[#0F7B4F]/15 whitespace-nowrap"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>Remind</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Credit Passport quick promo link */}
      <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F7B4F]/10 text-[#0F7B4F]">
            <TrendingUp className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Need supplier credit or a microfinance loan?
            </h3>
            <p className="text-xs text-slate-500">
              Generate your printable one-page Credit Passport summarizing recovery rate
              and repayment speed.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate("passport")}
          className="flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
        >
          <span>Open Credit Passport</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
