import type { BehaviorAssessment, BehaviorScore, Customer, Transaction } from "../types";
import { daysBetweenISO, formatPKR, getTodayISO, offsetDaysISO } from "./format";

export function assessCustomerBehavior(
  _customer: Customer,
  allTransactions: Transaction[],
  todayISO = getTodayISO()
): BehaviorAssessment {
  const sorted = [...allTransactions].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.createdAt.localeCompare(b.createdAt);
  });

  let totalCredit = 0;
  let totalPaid = 0;
  let lastPaymentDate: string | null = null;
  let firstActivityDate: string | null = null;

  // FIFO credit chunks to compute average days to settle
  const creditQueue: Array<{ date: string; remaining: number }> = [];
  let weightedSettleDays = 0;
  let settledAmountTotal = 0;

  const fourteenDaysAgoISO = offsetDaysISO(-14);
  let balance14dAgo = 0;

  for (const tx of sorted) {
    if (!firstActivityDate) firstActivityDate = tx.date;
    totalCredit += tx.credit;
    totalPaid += tx.payment;

    if (tx.date <= fourteenDaysAgoISO) {
      balance14dAgo += tx.credit - tx.payment;
    }

    if (tx.credit > 0) {
      creditQueue.push({ date: tx.date, remaining: tx.credit });
    }

    if (tx.payment > 0) {
      lastPaymentDate = tx.date;
      let payRem = tx.payment;
      while (payRem > 0 && creditQueue.length > 0) {
        const head = creditQueue[0];
        const used = Math.min(head.remaining, payRem);
        const days = Math.max(0, daysBetweenISO(head.date, tx.date));
        weightedSettleDays += used * days;
        settledAmountTotal += used;
        head.remaining -= used;
        payRem -= used;
        if (head.remaining <= 0) {
          creditQueue.shift();
        }
      }
    }
  }

  const currentBalance = Math.max(0, totalCredit - totalPaid);
  const netBalance = totalCredit - totalPaid;

  const daysSinceLastPayment = lastPaymentDate
    ? Math.max(0, daysBetweenISO(lastPaymentDate, todayISO))
    : null;

  const daysSinceOldestActivity = firstActivityDate
    ? Math.max(0, daysBetweenISO(firstActivityDate, todayISO))
    : null;

  // Include open unpaid credits when measuring average settle pace if no settled amounts yet
  let averageDaysToSettle: number | null = null;
  if (settledAmountTotal > 0) {
    averageDaysToSettle = Math.round(weightedSettleDays / settledAmountTotal);
  } else if (creditQueue.length > 0) {
    const openWeighted = creditQueue.reduce((acc, c) => {
      return acc + c.remaining * Math.max(0, daysBetweenISO(c.date, todayISO));
    }, 0);
    const openTotal = creditQueue.reduce((acc, c) => acc + c.remaining, 0);
    if (openTotal > 0) {
      averageDaysToSettle = Math.round(openWeighted / openTotal);
    }
  }

  const balanceDelta14d = netBalance - balance14dAgo;
  let balanceTrend: "decreasing" | "steady" | "rising" = "steady";
  if (balanceDelta14d > 200) {
    balanceTrend = "rising";
  } else if (balanceDelta14d < -200) {
    balanceTrend = "decreasing";
  }

  // Overdue: balance > 0 and (no payment in 14+ days, or never paid and oldest unpaid credit >= 14 days)
  const oldestOpenDate = creditQueue[0]?.date ?? firstActivityDate;
  const openDaysWithoutPayment =
    daysSinceLastPayment !== null
      ? daysSinceLastPayment
      : oldestOpenDate
        ? Math.max(0, daysBetweenISO(oldestOpenDate, todayISO))
        : 0;

  const isOverdue = currentBalance > 0 && openDaysWithoutPayment >= 14;

  // Transparent rule-based heuristic scoring
  let riskPoints = 0;
  const reasons: string[] = [];

  if (currentBalance <= 0) {
    reasons.push("Account is currently settled (Rs 0 outstanding).");
  } else {
    if (daysSinceLastPayment === null) {
      if (openDaysWithoutPayment >= 14) {
        riskPoints += 2;
        reasons.push(`No payments recorded yet (${openDaysWithoutPayment} days since first credit).`);
      } else {
        riskPoints += 1;
        reasons.push(`New credit account (${openDaysWithoutPayment} days old, awaiting first payment).`);
      }
    } else if (daysSinceLastPayment >= 21) {
      riskPoints += 2;
      reasons.push(`No payment received in ${daysSinceLastPayment} days.`);
    } else if (daysSinceLastPayment >= 14) {
      riskPoints += 1;
      reasons.push(`Last payment was ${daysSinceLastPayment} days ago (overdue threshold: 14 days).`);
    } else {
      reasons.push(`Recent payment recorded ${daysSinceLastPayment} day${daysSinceLastPayment === 1 ? "" : "s"} ago.`);
    }

    if (averageDaysToSettle !== null) {
      if (averageDaysToSettle > 20) {
        riskPoints += 2;
        reasons.push(`Slow settlement pace (averaging ${averageDaysToSettle} days to clear udhaar).`);
      } else if (averageDaysToSettle > 10) {
        riskPoints += 1;
        reasons.push(`Moderate settlement pace (averaging ${averageDaysToSettle} days).`);
      } else {
        reasons.push(`Fast settlement history (averaging ${averageDaysToSettle} days).`);
      }
    }

    if (balanceTrend === "rising") {
      riskPoints += 1;
      reasons.push(`Balance grew by ${formatPKR(balanceDelta14d)} over the last 14 days.`);
    } else if (balanceTrend === "decreasing") {
      reasons.push(`Balance dropped by ${formatPKR(Math.abs(balanceDelta14d))} over the last 14 days.`);
    } else {
      reasons.push("Balance has remained steady over the last 14 days.");
    }
  }

  let score: BehaviorScore = "Reliable";
  if (currentBalance > 0) {
    if (riskPoints >= 3) {
      score = "At Risk";
    } else if (riskPoints >= 1) {
      score = "Watch";
    }
  }

  return {
    score,
    currentBalance: netBalance,
    totalCredit,
    totalPaid,
    daysSinceLastPayment,
    daysSinceOldestActivity,
    averageDaysToSettle,
    balanceTrend,
    balanceDelta14d,
    isOverdue,
    reasons,
  };
}
