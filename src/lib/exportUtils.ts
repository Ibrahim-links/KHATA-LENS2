import type { Customer, ShopSettings, Transaction } from "../types";
import { getTodayISO } from "./format";

export interface KhataBackupPayload {
  version: 1;
  exportedAt: string;
  settings: ShopSettings;
  customers: Customer[];
  transactions: Transaction[];
}

function escapeCSV(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportLedgerCSV(
  shopName: string,
  customers: Customer[],
  transactions: Transaction[]
): void {
  const customerMap = new Map(customers.map((c) => [c.id, c]));
  const sorted = [...transactions].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.createdAt.localeCompare(b.createdAt);
  });

  const runningByCustomer = new Map<string, number>();
  const header = [
    "Date",
    "Customer Name",
    "Phone",
    "Item / Note",
    "Credit Given (PKR)",
    "Payment Received (PKR)",
    "Running Balance (PKR)",
    "Written Notebook Balance",
    "Source",
  ].join(",");

  const rows = sorted.map((tx) => {
    const cust = customerMap.get(tx.customerId);
    const prev = runningByCustomer.get(tx.customerId) ?? 0;
    const next = prev + tx.credit - tx.payment;
    runningByCustomer.set(tx.customerId, next);

    return [
      escapeCSV(tx.date),
      escapeCSV(cust?.name ?? "Unknown"),
      escapeCSV(cust?.phone ?? ""),
      escapeCSV(tx.note),
      escapeCSV(tx.credit),
      escapeCSV(tx.payment),
      escapeCSV(next),
      escapeCSV(tx.writtenBalance ?? ""),
      escapeCSV(tx.source),
    ].join(",");
  });

  const slug = shopName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "") || "khatalens";
  triggerDownload(
    `${slug}-ledger-${getTodayISO()}.csv`,
    [header, ...rows].join("\n"),
    "text/csv;charset=utf-8;"
  );
}

export function exportBackupJSON(
  settings: ShopSettings,
  customers: Customer[],
  transactions: Transaction[]
): void {
  const payload: KhataBackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings,
    customers,
    transactions,
  };
  const slug = settings.shopName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "") || "khatalens";
  triggerDownload(
    `${slug}-backup-${getTodayISO()}.json`,
    JSON.stringify(payload, null, 2),
    "application/json"
  );
}

export function parseBackupJSON(rawText: string): KhataBackupPayload {
  const parsed = JSON.parse(rawText) as Partial<KhataBackupPayload>;
  if (
    !parsed ||
    !Array.isArray(parsed.customers) ||
    !Array.isArray(parsed.transactions)
  ) {
    throw new Error("Invalid backup file. Missing customers or transactions.");
  }

  for (const c of parsed.customers) {
    if (!c || typeof c.id !== "string" || typeof c.name !== "string") {
      throw new Error("Backup file has malformed customer records.");
    }
  }

  for (const t of parsed.transactions) {
    if (
      !t ||
      typeof t.id !== "string" ||
      typeof t.customerId !== "string" ||
      typeof t.credit !== "number" ||
      typeof t.payment !== "number"
    ) {
      throw new Error("Backup file has malformed transaction records.");
    }
  }

  return {
    version: 1,
    exportedAt: parsed.exportedAt || new Date().toISOString(),
    settings: parsed.settings as ShopSettings,
    customers: parsed.customers,
    transactions: parsed.transactions,
  };
}
