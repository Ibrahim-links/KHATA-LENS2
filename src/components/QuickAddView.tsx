import { useMemo, useRef, useState } from "react";
import {
  Mic,
  MicOff,
  Sparkles,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  UserCheck,
  UserPlus,
  Loader2,
} from "lucide-react";
import type { Customer, EditableReviewRow, Transaction } from "../types";
import { generateId, getTodayISO } from "../lib/format";
import { matchCustomerName } from "../lib/nameMatcher";
import { auditScanRows } from "../lib/auditor";

interface QuickAddViewProps {
  customers: Customer[];
  transactions: Transaction[];
  onImportRows: (
    rows: EditableReviewRow[],
    source: "scan" | "quick_add"
  ) => void;
  onToast: (type: "success" | "error" | "info", message: string) => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const EXAMPLE_LINES = [
  "Aslam ne 500 ka udhaar liya, Bilal ne 200 wapas kiye",
  "Tariq ko 1400 ka samaan diya aaj, Haji Rashid se 2500 jama hue",
  "Imran Bakery 850 milk & sugar udhaar",
];

export function QuickAddView({
  customers,
  transactions,
  onImportRows,
  onToast,
}: QuickAddViewProps) {
  const [text, setText] = useState("");
  const [speechLang, setSpeechLang] = useState<"ur-PK" | "en-PK">("ur-PK");
  const [isListening, setIsListening] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [rows, setRows] = useState<EditableReviewRow[]>([]);

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);

  const speechSupported =
    typeof window !== "undefined" &&
    Boolean(
      (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: unknown })
          .webkitSpeechRecognition
    );

  const auditReport = useMemo(() => {
    if (rows.length === 0) return null;
    return auditScanRows(rows, transactions, customers, "per_customer");
  }, [rows, transactions, customers]);

  const toggleVoice = () => {
    if (!speechSupported) {
      onToast(
        "info",
        "Voice recognition is not supported in this browser. Type your note below."
      );
      return;
    }

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstanceLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;

    const rec = new SpeechRec();
    rec.lang = speechLang;
    rec.continuous = true;
    rec.interimResults = true;

    const baseText = text.trim() ? text.trim() + " " : "";
    rec.onresult = (event) => {
      let finalChunk = "";
      let interimChunk = "";
      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) {
          finalChunk += res[0].transcript + " ";
        } else {
          interimChunk += res[0].transcript;
        }
      }
      setText((baseText + finalChunk + interimChunk).trimStart());
    };

    rec.onerror = (err) => {
      setIsListening(false);
      if (err.error !== "aborted") {
        onToast("error", `Microphone error: ${err.error}`);
      }
    };

    rec.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = rec;
    rec.start();
    setIsListening(true);
  };

  const addBlankRow = () => {
    const newRow: EditableReviewRow = {
      rowId: generateId("qa"),
      approved: true,
      date: getTodayISO(),
      customerName: "",
      itemNote: "",
      creditAmount: "",
      paymentAmount: "",
      writtenRunningBalance: "",
      confidence: 1,
      cellConfidences: {
        date: 1,
        customerName: 1,
        itemNote: 1,
        creditAmount: 1,
        paymentAmount: 1,
        writtenRunningBalance: 1,
      },
      unreadableReason: null,
      match: matchCustomerName("", customers),
    };
    setRows((prev) => [...prev, newRow]);
  };

  const handleExtract = async () => {
    if (!text.trim()) {
      onToast("error", "Type or speak at least one entry first.");
      return;
    }
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
    }

    setIsExtracting(true);
    setExtractError(null);

    try {
      const res = await fetch("/api/ai/quick-add", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: text.trim(),
          existingCustomers: customers.map((c) => c.name),
          referenceDate: getTodayISO(),
        }),
      });
      const data = (await res.json()) as {
        entries?: Array<{
          date: string | null;
          customerName: string | null;
          itemNote: string | null;
          creditAmount: number | null;
          paymentAmount: number | null;
          confidence?: number;
        }>;
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || "Could not parse Quick Add text.");
      }

      const entries = Array.isArray(data.entries) ? data.entries : [];
      if (entries.length === 0) {
        setExtractError(
          "No clear customer transactions found in that line. You can add them manually below."
        );
        if (rows.length === 0) addBlankRow();
        return;
      }

      const mapped: EditableReviewRow[] = entries.map((e) => {
        const name = (e.customerName ?? "").trim();
        const conf = typeof e.confidence === "number" ? e.confidence : 0.85;
        return {
          rowId: generateId("qa"),
          approved: true,
          date: e.date || getTodayISO(),
          customerName: name,
          itemNote: e.itemNote || "",
          creditAmount:
            e.creditAmount && e.creditAmount > 0 ? String(e.creditAmount) : "",
          paymentAmount:
            e.paymentAmount && e.paymentAmount > 0 ? String(e.paymentAmount) : "",
          writtenRunningBalance: "",
          confidence: conf,
          cellConfidences: {
            date: conf,
            customerName: name ? conf : 0.4,
            itemNote: conf,
            creditAmount: conf,
            paymentAmount: conf,
            writtenRunningBalance: 1,
          },
          unreadableReason: null,
          match: matchCustomerName(name, customers),
        };
      });

      setRows(mapped);
      onToast("success", `Extracted ${mapped.length} entry for confirmation.`);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to extract entries.";
      setExtractError(msg);
      if (rows.length === 0) addBlankRow();
      onToast("error", msg);
    } finally {
      setIsExtracting(false);
    }
  };

  const updateField = (
    rowId: string,
    field: "date" | "customerName" | "itemNote" | "creditAmount" | "paymentAmount",
    val: string
  ) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.rowId !== rowId) return r;
        const next = { ...r, [field]: val };
        if (field === "customerName") {
          next.match = matchCustomerName(val, customers);
        }
        return next;
      })
    );
  };

  const confirmMatch = (rowId: string, linkExisting: boolean) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.rowId !== rowId) return r;
        if (linkExisting) {
          return {
            ...r,
            customerName: r.match.matchedCustomerName || r.customerName,
            match: {
              ...r.match,
              status: "exact",
              userConfirmed: true,
            },
          };
        }
        return {
          ...r,
          match: {
            ...r.match,
            status: "new",
            matchedCustomerId: null,
            matchedCustomerName: null,
            userConfirmed: true,
          },
        };
      })
    );
  };

  const handleSaveAll = () => {
    const valid = rows.filter((r) => r.approved);
    if (valid.length === 0) {
      onToast("error", "Add at least one entry to save.");
      return;
    }
    for (let i = 0; i < valid.length; i++) {
      const r = valid[i];
      if (!r.customerName.trim()) {
        onToast("error", `Row ${i + 1}: Customer name is required.`);
        return;
      }
      const c = Number(r.creditAmount) || 0;
      const p = Number(r.paymentAmount) || 0;
      if (c <= 0 && p <= 0) {
        onToast(
          "error",
          `Row ${i + 1} (${r.customerName}): Enter Credit or Payment > 0.`
        );
        return;
      }
    }

    onImportRows(valid, "quick_add");
    setRows([]);
    setText("");
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Quick Add (Voice & Text)
        </h1>
        <p className="text-sm text-slate-500">
          Speak or type daily udhaar and payments in Roman Urdu or English. Review
          before saving.
        </p>
      </div>

      {/* Input box + Mic */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="quick-add-input"
            className="text-sm font-semibold text-slate-800"
          >
            Describe transactions naturally
          </label>
          <div className="flex items-center gap-2">
            <select
              aria-label="Speech language"
              value={speechLang}
              onChange={(e) =>
                setSpeechLang(e.target.value as "ur-PK" | "en-PK")
              }
              className="min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700"
            >
              <option value="ur-PK">Voice: Urdu / Roman (ur-PK)</option>
              <option value="en-PK">Voice: English (en-PK)</option>
            </select>
          </div>
        </div>

        <textarea
          id="quick-add-input"
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder='e.g. "Aslam ne 500 ka udhaar liya, Bilal ne 200 wapas kiye"'
          className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-base text-slate-900 focus:border-[#0F7B4F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F7B4F]/20"
        />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleVoice}
              className={`flex min-h-[46px] items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${
                isListening
                  ? "bg-red-600 text-white hover:bg-red-700"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {isListening ? (
                <>
                  <MicOff className="h-4 w-4" />
                  <span>Stop Listening</span>
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4 text-[#0F7B4F]" />
                  <span>Speak Entry</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={addBlankRow}
              className="flex min-h-[46px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-4 w-4" />
              <span>Manual Row</span>
            </button>
          </div>

          <button
            type="button"
            disabled={isExtracting || !text.trim()}
            onClick={handleExtract}
            className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#0F7B4F] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0B633F] disabled:opacity-50"
          >
            {isExtracting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            <span>{isExtracting ? "Extracting..." : "Extract Entries"}</span>
          </button>
        </div>

        {/* Clickable examples */}
        <div className="border-t border-slate-100 pt-3">
          <p className="text-xs font-medium text-slate-500">Try an example:</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {EXAMPLE_LINES.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => setText(ex)}
                className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-left text-xs text-slate-700 hover:border-[#0F7B4F]/40 hover:bg-emerald-50/40"
              >
                &ldquo;{ex}&rdquo;
              </button>
            ))}
          </div>
        </div>
      </section>

      {extractError && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div>
            <p className="font-semibold">AI extraction unavailable</p>
            <p className="text-xs text-amber-800">{extractError}</p>
          </div>
        </div>
      )}

      {/* Confirmation Table */}
      {rows.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Confirm Entries Before Saving
              </h2>
              {auditReport && (
                <p
                  className={`mt-0.5 text-xs font-medium ${
                    auditReport.issueCount > 0 ? "text-red-700" : "text-[#0F7B4F]"
                  }`}
                >
                  {auditReport.summaryText}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={handleSaveAll}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0F7B4F] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0B633F]"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Save {rows.length} to Ledger</span>
            </button>
          </div>

          <div className="divide-y divide-slate-100 p-4 space-y-3">
            {rows.map((r) => (
              <div key={r.rowId} className="pt-3 first:pt-0 space-y-2.5">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-medium text-slate-500">
                      Customer
                    </label>
                    <input
                      type="text"
                      value={r.customerName}
                      onChange={(e) =>
                        updateField(r.rowId, "customerName", e.target.value)
                      }
                      placeholder="Customer name"
                      className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#0F7B4F] focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-medium text-slate-500">
                      Item / Note
                    </label>
                    <input
                      type="text"
                      value={r.itemNote}
                      onChange={(e) =>
                        updateField(r.rowId, "itemNote", e.target.value)
                      }
                      placeholder="Note"
                      className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#0F7B4F] focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-500">
                      Credit (Rs)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={r.creditAmount}
                      onChange={(e) =>
                        updateField(r.rowId, "creditAmount", e.target.value)
                      }
                      placeholder="0"
                      className="font-num mt-1 min-h-[40px] w-full rounded-xl border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#0F7B4F] focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-500">
                      Paid (Rs)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={r.paymentAmount}
                      onChange={(e) =>
                        updateField(r.rowId, "paymentAmount", e.target.value)
                      }
                      placeholder="0"
                      className="font-num mt-1 min-h-[40px] w-full rounded-xl border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#0F7B4F] focus:outline-none"
                    />
                  </div>

                  <div className="flex items-end gap-2 sm:col-span-2">
                    <div className="flex-1">
                      <label className="block text-[11px] font-medium text-slate-500">
                        Date
                      </label>
                      <input
                        type="date"
                        value={r.date}
                        onChange={(e) =>
                          updateField(r.rowId, "date", e.target.value)
                        }
                        className="font-num mt-1 min-h-[40px] w-full rounded-xl border border-slate-200 px-2 text-xs text-slate-900 focus:border-[#0F7B4F] focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setRows((prev) => prev.filter((x) => x.rowId !== r.rowId))
                      }
                      aria-label="Remove entry"
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {r.match.status === "ambiguous" && !r.match.userConfirmed && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs">
                    <span className="font-medium text-amber-900">
                      {r.match.reason}
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => confirmMatch(r.rowId, true)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#0F7B4F] px-2.5 font-semibold text-white"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        <span>Link to {r.match.matchedCustomerName}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => confirmMatch(r.rowId, false)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 font-semibold text-slate-700"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        <span>New Customer</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
