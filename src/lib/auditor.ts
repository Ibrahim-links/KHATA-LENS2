import type {
  AuditIssue,
  AuditReport,
  Customer,
  EditableReviewRow,
  Transaction,
} from "../types";
import {
  daysBetweenISO,
  formatPKR,
  getTodayISO,
  parseStrictISODate,
} from "./format";
import { normalizeName } from "./nameMatcher";

function validateTransactionDate(dateStr: string, todayISO: string): string | null {
  if (!dateStr || !dateStr.trim()) {
    return "Missing date";
  }
  const parsed = parseStrictISODate(dateStr);
  if (!parsed) {
    return `Impossible or invalid date "${dateStr}"`;
  }
  const diffFromToday = daysBetweenISO(todayISO, dateStr);
  if (diffFromToday > 1) {
    return `Future date "${dateStr}" is after today`;
  }
  if (diffFromToday < -3650) {
    return `Date "${dateStr}" is more than 10 years old`;
  }
  return null;
}

function buildAuditSummary(issues: AuditIssue[]): {
  issueCount: number;
  totalAmountAtRisk: number;
  summaryText: string;
} {
  const issueCount = issues.length;
  const totalAmountAtRisk = issues.reduce((sum, i) => sum + Math.abs(i.amountAtRisk), 0);
  if (issueCount === 0) {
    return {
      issueCount: 0,
      totalAmountAtRisk: 0,
      summaryText: "0 issues found — running balances, dates, and entries look clean.",
    };
  }
  const issueWord = issueCount === 1 ? "issue" : "issues";
  return {
    issueCount,
    totalAmountAtRisk,
    summaryText: `${issueCount} ${issueWord} found, ${formatPKR(totalAmountAtRisk)} at risk.`,
  };
}

export function auditScanRows(
  rows: EditableReviewRow[],
  existingTransactions: Transaction[],
  customers: Customer[],
  preferredMode: "auto" | "per_customer" | "cumulative" = "auto"
): AuditReport {
  const activeRows = rows.filter((r) => r.approved);
  const todayISO = getTodayISO();
  const issues: AuditIssue[] = [];

  // 1. Date validation
  for (const row of activeRows) {
    const dateError = validateTransactionDate(row.date, todayISO);
    if (dateError) {
      const amt = Math.max(
        Number(row.creditAmount) || 0,
        Number(row.paymentAmount) || 0
      );
      issues.push({
        id: `date_${row.rowId}`,
        targetId: row.rowId,
        customerName: row.customerName || "Unknown",
        type: "impossible_date",
        severity: "error",
        message: dateError,
        amountAtRisk: amt,
      });
    }
  }

  // 2. Duplicate detection within scanned rows + against existing transactions
  const customerIdToNorm = new Map<string, string>();
  for (const c of customers) {
    customerIdToNorm.set(c.id, normalizeName(c.name));
  }

  for (let i = 0; i < activeRows.length; i++) {
    const a = activeRows[i];
    const normA =
      a.match.matchedCustomerName
        ? normalizeName(a.match.matchedCustomerName)
        : normalizeName(a.customerName);
    const creditA = Number(a.creditAmount) || 0;
    const payA = Number(a.paymentAmount) || 0;
    const amountA = creditA > 0 ? creditA : payA;
    const kindA = creditA > 0 ? "credit" : "payment";
    if (!normA || amountA <= 0) continue;

    // Check against earlier scanned rows
    let foundDup = false;
    for (let j = 0; j < i; j++) {
      const b = activeRows[j];
      const normB =
        b.match.matchedCustomerName
          ? normalizeName(b.match.matchedCustomerName)
          : normalizeName(b.customerName);
      const creditB = Number(b.creditAmount) || 0;
      const payB = Number(b.paymentAmount) || 0;
      const amountB = creditB > 0 ? creditB : payB;
      const kindB = creditB > 0 ? "credit" : "payment";

      if (normA === normB && kindA === kindB && amountA === amountB) {
        const dayGap = Math.abs(daysBetweenISO(a.date, b.date));
        if (parseStrictISODate(a.date) && parseStrictISODate(b.date) && dayGap <= 1) {
          issues.push({
            id: `dup_scan_${a.rowId}`,
            targetId: a.rowId,
            customerName: a.customerName,
            type: "duplicate",
            severity: "warning",
            message: `Possible duplicate ${kindA} of ${formatPKR(amountA)} for ${a.customerName} within 1 day.`,
            amountAtRisk: amountA,
          });
          foundDup = true;
          break;
        }
      }
    }

    // Check against existing ledger transactions
    if (!foundDup && a.match.matchedCustomerId && parseStrictISODate(a.date)) {
      const matchingExisting = existingTransactions.find((tx) => {
        if (tx.customerId !== a.match.matchedCustomerId) return false;
        const txAmount = tx.credit > 0 ? tx.credit : tx.payment;
        const txKind = tx.credit > 0 ? "credit" : "payment";
        if (txKind !== kindA || txAmount !== amountA) return false;
        return Math.abs(daysBetweenISO(tx.date, a.date)) <= 1;
      });
      if (matchingExisting) {
        issues.push({
          id: `dup_existing_${a.rowId}`,
          targetId: a.rowId,
          customerName: a.customerName,
          type: "duplicate",
          severity: "warning",
          message: `Already in ledger: ${formatPKR(amountA)} ${kindA} on ${matchingExisting.date}.`,
          amountAtRisk: amountA,
        });
      }
    }
  }

  // 3. Running balance math verification (per-customer vs cumulative page total)
  const computePerCustomerIssues = (): AuditIssue[] => {
    const runningMap = new Map<string, number>();
    // Seed with existing customer balances if matched
    for (const c of customers) {
      const bal = existingTransactions
        .filter((t) => t.customerId === c.id)
        .reduce((acc, t) => acc + t.credit - t.payment, 0);
      runningMap.set(normalizeName(c.name), bal);
    }

    const found: AuditIssue[] = [];
    for (const row of activeRows) {
      const key =
        row.match.matchedCustomerName
          ? normalizeName(row.match.matchedCustomerName)
          : normalizeName(row.customerName) || row.rowId;
      const credit = Number(row.creditAmount) || 0;
      const payment = Number(row.paymentAmount) || 0;
      const prev = runningMap.get(key) ?? 0;
      const expected = prev + credit - payment;
      runningMap.set(key, expected);

      if (row.writtenRunningBalance.trim() !== "") {
        const written = Number(row.writtenRunningBalance);
        if (Number.isFinite(written) && Math.abs(expected - written) > 0) {
          const diff = Math.abs(expected - written);
          found.push({
            id: `math_${row.rowId}`,
            targetId: row.rowId,
            customerName: row.customerName,
            type: "math_mismatch",
            severity: "error",
            message: `Math mismatch for ${row.customerName || "row"}: computed ${formatPKR(expected)}, notebook says ${formatPKR(written)} (off by ${formatPKR(diff)}).`,
            amountAtRisk: diff,
            expectedValue: expected,
          });
        }
      }
    }
    return found;
  };

  const computeCumulativeIssues = (): AuditIssue[] => {
    let running = 0;
    const found: AuditIssue[] = [];
    for (const row of activeRows) {
      const credit = Number(row.creditAmount) || 0;
      const payment = Number(row.paymentAmount) || 0;
      running = running + credit - payment;

      if (row.writtenRunningBalance.trim() !== "") {
        const written = Number(row.writtenRunningBalance);
        if (Number.isFinite(written) && Math.abs(running - written) > 0) {
          const diff = Math.abs(running - written);
          found.push({
            id: `math_${row.rowId}`,
            targetId: row.rowId,
            customerName: row.customerName,
            type: "math_mismatch",
            severity: "error",
            message: `Page balance mismatch: computed ${formatPKR(running)}, notebook says ${formatPKR(written)} (off by ${formatPKR(diff)}).`,
            amountAtRisk: diff,
            expectedValue: running,
          });
        }
      }
    }
    return found;
  };

  let modeUsed: "per_customer" | "cumulative" = "per_customer";
  let mathIssues: AuditIssue[] = [];

  if (preferredMode === "cumulative") {
    modeUsed = "cumulative";
    mathIssues = computeCumulativeIssues();
  } else if (preferredMode === "per_customer") {
    modeUsed = "per_customer";
    mathIssues = computePerCustomerIssues();
  } else {
    const perCust = computePerCustomerIssues();
    const cumul = computeCumulativeIssues();
    if (cumul.length < perCust.length) {
      modeUsed = "cumulative";
      mathIssues = cumul;
    } else {
      modeUsed = "per_customer";
      mathIssues = perCust;
    }
  }

  const allIssues = [...mathIssues, ...issues];
  const summary = buildAuditSummary(allIssues);
  return {
    issues: allIssues,
    ...summary,
    modeUsed,
  };
}

export function auditSavedLedger(
  customers: Customer[],
  transactions: Transaction[]
): AuditReport {
  const todayISO = getTodayISO();
  const issues: AuditIssue[] = [];
  const customerMap = new Map(customers.map((c) => [c.id, c]));

  // Group by customer and sort chronologically
  const byCustomer = new Map<string, Transaction[]>();
  for (const tx of transactions) {
    const list = byCustomer.get(tx.customerId) ?? [];
    list.push(tx);
    byCustomer.set(tx.customerId, list);
  }

  for (const [customerId, list] of byCustomer.entries()) {
    const customerName = customerMap.get(customerId)?.name ?? "Unknown Customer";
    const sorted = [...list].sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.createdAt.localeCompare(b.createdAt);
    });

    let running = 0;
    for (let i = 0; i < sorted.length; i++) {
      const tx = sorted[i];
      running += tx.credit - tx.payment;

      // Date check
      const dateErr = validateTransactionDate(tx.date, todayISO);
      if (dateErr) {
        issues.push({
          id: `date_${tx.id}`,
          targetId: tx.id,
          customerName,
          type: "impossible_date",
          severity: "error",
          message: `${customerName}: ${dateErr}`,
          amountAtRisk: Math.max(tx.credit, tx.payment),
        });
      }

      // Running balance vs written balance check
      if (tx.writtenBalance !== null && tx.writtenBalance !== undefined) {
        if (Math.abs(running - tx.writtenBalance) > 0) {
          const diff = Math.abs(running - tx.writtenBalance);
          issues.push({
            id: `math_${tx.id}`,
            targetId: tx.id,
            customerName,
            type: "math_mismatch",
            severity: "error",
            message: `${customerName} (${tx.date}): written balance ${formatPKR(tx.writtenBalance)} differs from computed ${formatPKR(running)} (off by ${formatPKR(diff)}).`,
            amountAtRisk: diff,
            expectedValue: running,
          });
        }
      }

      // Duplicate check against prior entries of same customer
      const txAmount = tx.credit > 0 ? tx.credit : tx.payment;
      const txKind = tx.credit > 0 ? "credit" : "payment";
      if (txAmount > 0 && parseStrictISODate(tx.date)) {
        for (let j = 0; j < i; j++) {
          const prev = sorted[j];
          const prevAmt = prev.credit > 0 ? prev.credit : prev.payment;
          const prevKind = prev.credit > 0 ? "credit" : "payment";
          if (
            prevKind === txKind &&
            prevAmt === txAmount &&
            parseStrictISODate(prev.date) &&
            Math.abs(daysBetweenISO(prev.date, tx.date)) <= 1
          ) {
            issues.push({
              id: `dup_${tx.id}`,
              targetId: tx.id,
              customerName,
              type: "duplicate",
              severity: "warning",
              message: `${customerName}: duplicate ${txKind} of ${formatPKR(txAmount)} on ${tx.date} (also recorded ${prev.date}).`,
              amountAtRisk: txAmount,
            });
            break;
          }
        }
      }
    }
  }

  const summary = buildAuditSummary(issues);
  return {
    issues,
    ...summary,
  };
}
