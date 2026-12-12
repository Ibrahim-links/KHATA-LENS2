export type ShopType = "Kiryana" | "Tailor" | "Hardware" | "Pharmacy" | "General";

export interface ShopSettings {
  shopName: string;
  ownerName: string;
  shopType: ShopType;
  phone: string;
  city: string;
  paymentAccountLabel?: string;
  hasCompletedOnboarding: boolean;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  notes: string;
  createdAt: string;
}

export type TransactionSource = "manual" | "scan" | "quick_add" | "demo";

export interface Transaction {
  id: string;
  customerId: string;
  date: string; // YYYY-MM-DD
  note: string;
  credit: number; // udhaar given
  payment: number; // payment received (jama)
  writtenBalance?: number | null;
  source: TransactionSource;
  createdAt: string;
}

export interface CellConfidences {
  date: number;
  customerName: number;
  itemNote: number;
  creditAmount: number;
  paymentAmount: number;
  writtenRunningBalance: number;
}

export interface ScannedRowRaw {
  date: string | null;
  customerName: string | null;
  itemNote: string | null;
  creditAmount: number | null;
  paymentAmount: number | null;
  writtenRunningBalance: number | null;
  confidence: number;
  cellConfidences?: Partial<CellConfidences>;
  unreadableReason?: string | null;
}

export type NameMatchStatus = "exact" | "ambiguous" | "new";

export interface NameMatchResult {
  status: NameMatchStatus;
  matchedCustomerId: string | null;
  matchedCustomerName: string | null;
  confidence: number;
  reason: string;
  candidates: Array<{ id: string; name: string; score: number }>;
  userConfirmed: boolean;
}

export interface EditableReviewRow {
  rowId: string;
  approved: boolean;
  date: string;
  customerName: string;
  itemNote: string;
  creditAmount: string;
  paymentAmount: string;
  writtenRunningBalance: string;
  confidence: number;
  cellConfidences: CellConfidences;
  unreadableReason: string | null;
  match: NameMatchResult;
}

export type AuditIssueType = "math_mismatch" | "duplicate" | "impossible_date";

export interface AuditIssue {
  id: string;
  targetId: string; // transactionId or rowId
  customerName?: string;
  type: AuditIssueType;
  severity: "error" | "warning";
  message: string;
  amountAtRisk: number;
  expectedValue?: number;
}

export interface AuditReport {
  issues: AuditIssue[];
  issueCount: number;
  totalAmountAtRisk: number;
  summaryText: string;
  modeUsed?: "per_customer" | "cumulative";
}

export type BehaviorScore = "Reliable" | "Watch" | "At Risk";

export interface BehaviorAssessment {
  score: BehaviorScore;
  currentBalance: number;
  totalCredit: number;
  totalPaid: number;
  daysSinceLastPayment: number | null;
  daysSinceOldestActivity: number | null;
  averageDaysToSettle: number | null;
  balanceTrend: "decreasing" | "steady" | "rising";
  balanceDelta14d: number;
  isOverdue: boolean;
  reasons: string[];
}

export type ReminderLanguage = "roman_urdu" | "english" | "urdu";

export type AppView =
  | "dashboard"
  | "customers"
  | "customer_detail"
  | "scan"
  | "quick_add"
  | "passport";
