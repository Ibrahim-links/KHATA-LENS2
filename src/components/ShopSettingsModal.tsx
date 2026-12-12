import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { X, Store, Download, Upload, FileSpreadsheet } from "lucide-react";
import type { Customer, ShopSettings, ShopType, Transaction } from "../types";
import {
  exportBackupJSON,
  exportLedgerCSV,
  parseBackupJSON,
  type KhataBackupPayload,
} from "../lib/exportUtils";

interface ShopSettingsModalProps {
  open: boolean;
  settings: ShopSettings;
  customers: Customer[];
  transactions: Transaction[];
  onSave: (updated: ShopSettings) => void;
  onRestoreBackup: (payload: KhataBackupPayload) => void;
  onToast: (type: "success" | "error" | "info", message: string) => void;
  onClose: () => void;
}

const SHOP_TYPES: ShopType[] = [
  "Kiryana",
  "Tailor",
  "Hardware",
  "Pharmacy",
  "General",
];

export function ShopSettingsModal({
  open,
  settings,
  customers,
  transactions,
  onSave,
  onRestoreBackup,
  onToast,
  onClose,
}: ShopSettingsModalProps) {
  const [form, setForm] = useState<ShopSettings>(settings);
  const [error, setError] = useState("");
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setForm(settings);
      setError("");
    }
  }, [open, settings]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!form.shopName.trim()) {
      setError("Shop name is required.");
      return;
    }
    onSave({
      ...form,
      shopName: form.shopName.trim(),
      ownerName: form.ownerName.trim() || "Shopkeeper",
      city: form.city.trim() || "Pakistan",
      phone: form.phone.trim(),
      paymentAccountLabel: form.paymentAccountLabel?.trim() || "",
    });
    onClose();
  };

  const handleRestoreFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = typeof reader.result === "string" ? reader.result : "";
        const payload = parseBackupJSON(text);
        onRestoreBackup(payload);
        onClose();
      } catch (err: unknown) {
        onToast(
          "error",
          err instanceof Error ? err.message : "Could not restore backup file."
        );
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-4 backdrop-blur-xs sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shop-settings-title"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F7B4F]/10 text-[#0F7B4F]">
              <Store className="h-5 w-5" />
            </div>
            <div>
              <h3
                id="shop-settings-title"
                className="text-lg font-semibold text-slate-900"
              >
                Shop Profile &amp; Backup
              </h3>
              <p className="text-xs text-slate-500">
                Used on WhatsApp reminders and your Credit Passport
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Shop Name
            </label>
            <input
              type="text"
              value={form.shopName}
              onChange={(e) => {
                setError("");
                setForm({ ...form, shopName: e.target.value });
              }}
              placeholder="e.g. Bismillah Kiryana Store"
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 focus:border-[#0F7B4F] focus:outline-none focus:ring-2 focus:ring-[#0F7B4F]/20"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Owner Name
              </label>
              <input
                type="text"
                value={form.ownerName}
                onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                placeholder="e.g. Haji Akram"
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 focus:border-[#0F7B4F] focus:outline-none focus:ring-2 focus:ring-[#0F7B4F]/20"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Shop Category
              </label>
              <select
                value={form.shopType}
                onChange={(e) =>
                  setForm({ ...form, shopType: e.target.value as ShopType })
                }
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:border-[#0F7B4F] focus:outline-none focus:ring-2 focus:ring-[#0F7B4F]/20"
              >
                {SHOP_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Shop Phone
              </label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="0300-1234567"
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 focus:border-[#0F7B4F] focus:outline-none focus:ring-2 focus:ring-[#0F7B4F]/20"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                City / Bazaar
              </label>
              <input
                type="text"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                placeholder="Lahore"
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 focus:border-[#0F7B4F] focus:outline-none focus:ring-2 focus:ring-[#0F7B4F]/20"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Payment Account (JazzCash / Easypaisa / Raast)
            </label>
            <input
              type="text"
              value={form.paymentAccountLabel ?? ""}
              onChange={(e) =>
                setForm({ ...form, paymentAccountLabel: e.target.value })
              }
              placeholder="e.g. Easypaisa / JazzCash: 0300-4128890"
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 focus:border-[#0F7B4F] focus:outline-none focus:ring-2 focus:ring-[#0F7B4F]/20"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Optional: automatically included in AI-generated WhatsApp reminders.
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] rounded-xl bg-[#0F7B4F] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0B633F]"
            >
              Save Profile
            </button>
          </div>
        </form>

        {/* Data Export & Backup Section */}
        <div className="mt-6 border-t border-slate-100 pt-5">
          <h4 className="text-sm font-semibold text-slate-900">
            Data Export &amp; Backup
          </h4>
          <p className="mt-0.5 text-xs text-slate-500">
            Download a spreadsheet for Excel/Google Sheets or save a full JSON backup to transfer devices.
          </p>

          <input
            ref={restoreInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleRestoreFile}
            className="hidden"
          />

          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            <button
              type="button"
              disabled={transactions.length === 0}
              onClick={() => {
                exportLedgerCSV(form.shopName || settings.shopName, customers, transactions);
                onToast("success", "Exported ledger CSV file.");
              }}
              className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#0F7B4F]" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => {
                exportBackupJSON(form, customers, transactions);
                onToast("success", "Backup file downloaded.");
              }}
              className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5 text-[#0F7B4F]" />
              <span>Save Backup</span>
            </button>

            <button
              type="button"
              onClick={() => restoreInputRef.current?.click()}
              className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Upload className="h-3.5 w-3.5 text-slate-600" />
              <span>Restore JSON</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
