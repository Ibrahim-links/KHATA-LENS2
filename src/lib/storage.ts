import type { Customer, ShopSettings, Transaction } from "../types";
import { DEFAULT_SHOP_SETTINGS } from "./demoData";

const STORAGE_KEYS = {
  settings: "khatalens_settings_v1",
  customers: "khatalens_customers_v1",
  transactions: "khatalens_transactions_v1",
};

export function loadSettings(): ShopSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.settings);
    if (!raw) return DEFAULT_SHOP_SETTINGS;
    return { ...DEFAULT_SHOP_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SHOP_SETTINGS;
  }
}

export function saveSettings(settings: ShopSettings): void {
  try {
    localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors silently
  }
}

export function loadCustomers(): Customer[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.customers);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomers(customers: Customer[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.customers, JSON.stringify(customers));
  } catch {
    // ignore
  }
}

export function loadTransactions(): Transaction[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.transactions);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveTransactions(transactions: Transaction[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.transactions, JSON.stringify(transactions));
  } catch {
    // ignore
  }
}

export function clearAllLedgerData(): void {
  try {
    localStorage.removeItem(STORAGE_KEYS.customers);
    localStorage.removeItem(STORAGE_KEYS.transactions);
  } catch {
    // ignore
  }
}
