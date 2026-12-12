import { useMemo, useRef, useState, type ChangeEvent } from "react";
import {
  Camera,
  Upload,
  FileImage,
  AlertTriangle,
  CheckCircle2,
  Plus,
  Trash2,
  UserCheck,
  UserPlus,
  Loader2,
  ArrowRight,
  RotateCcw,
} from "lucide-react";
import type {
  Customer,
  EditableReviewRow,
  ScannedRowRaw,
  Transaction,
} from "../types";
import { formatPKR, generateId, getTodayISO } from "../lib/format";
import { matchCustomerName } from "../lib/nameMatcher";
import { auditScanRows } from "../lib/auditor";

interface ScanNotebookViewProps {
  customers: Customer[];
  transactions: Transaction[];
  onImportRows: (
    rows: EditableReviewRow[],
    source: "scan" | "quick_add"
  ) => void;
  onToast: (type: "success" | "error" | "info", message: string) => void;
}

const SAMPLE_KHATA_PATH =
  "/src/assets/images/sample_khata_notebook_1797066267704.jpg";

function createBlankReviewRow(customers: Customer[]): EditableReviewRow {
  const today = getTodayISO();
  return {
    rowId: generateId("row"),
    approved: true,
    date: today,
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
}

function toReviewRow(
  raw: ScannedRowRaw,
  customers: Customer[]
): EditableReviewRow {
  const cName = (raw.customerName ?? "").trim();
  const baseConf = typeof raw.confidence === "number" ? raw.confidence : 0.7;
  const cc = raw.cellConfidences ?? {};

  return {
    rowId: generateId("row"),
    approved: true,
    date: raw.date ?? "",
    customerName: cName,
    itemNote: raw.itemNote ?? "",
    creditAmount:
      raw.creditAmount !== null && raw.creditAmount !== undefined
        ? String(raw.creditAmount)
        : "",
    paymentAmount:
      raw.paymentAmount !== null && raw.paymentAmount !== undefined
        ? String(raw.paymentAmount)
        : "",
    writtenRunningBalance:
      raw.writtenRunningBalance !== null && raw.writtenRunningBalance !== undefined
        ? String(raw.writtenRunningBalance)
        : "",
    confidence: baseConf,
    cellConfidences: {
      date: cc.date ?? (raw.date ? baseConf : 0.3),
      customerName: cc.customerName ?? (cName ? baseConf : 0.3),
      itemNote: cc.itemNote ?? (raw.itemNote ? baseConf : 0.6),
      creditAmount:
        cc.creditAmount ??
        (raw.creditAmount !== null && raw.creditAmount !== undefined
          ? baseConf
          : 0.5),
      paymentAmount:
        cc.paymentAmount ??
        (raw.paymentAmount !== null && raw.paymentAmount !== undefined
          ? baseConf
          : 0.5),
      writtenRunningBalance:
        cc.writtenRunningBalance ??
        (raw.writtenRunningBalance !== null &&
        raw.writtenRunningBalance !== undefined
          ? baseConf
          : 0.8),
    },
    unreadableReason: raw.unreadableReason ?? null,
    match: matchCustomerName(cName, customers),
  };
}

export function ScanNotebookView({
  customers,
  transactions,
  onImportRows,
  onToast,
}: ScanNotebookViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pageNotes, setPageNotes] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [rows, setRows] = useState<EditableReviewRow[]>([]);
  const [balanceMode, setBalanceMode] = useState<
    "auto" | "per_customer" | "cumulative"
  >("auto");

  const auditReport = useMemo(() => {
    if (rows.length === 0) return null;
    return auditScanRows(rows, transactions, customers, balanceMode);
  }, [rows, transactions, customers, balanceMode]);

  const ambiguousRows = useMemo(
    () =>
      rows.filter(
        (r) =>
          r.approved &&
          r.match.status === "ambiguous" &&
          !r.match.userConfirmed
      ),
    [rows]
  );

  const runGeminiScan = async (
    base64DataUrl: string,
    mimeType: string,
    displayUrl: string
  ) => {
    setPreviewUrl(displayUrl);
    setIsScanning(true);
    setScanError(null);
    setPageNotes(null);
    setRows([]);

    try {
      const res = await fetch("/api/ai/scan-notebook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: base64DataUrl,
          mimeType,
          referenceYear: new Date().getFullYear(),
        }),
      });
      const data = (await res.json()) as {
        pageNotes?: string | null;
        pageBalanceMode?: string;
        rows?: ScannedRowRaw[];
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || "Failed to read the notebook photo.");
      }

      const extracted = Array.isArray(data.rows) ? data.rows : [];
      if (extracted.length === 0) {
        setScanError(
          "No readable ledger rows were detected in this image. You can add rows manually below or try a clearer photo."
        );
        setRows([createBlankReviewRow(customers)]);
        return;
      }

      setPageNotes(data.pageNotes ?? null);
      if (data.pageBalanceMode === "cumulative") {
        setBalanceMode("cumulative");
      } else if (data.pageBalanceMode === "per_customer") {
        setBalanceMode("per_customer");
      } else {
        setBalanceMode("auto");
      }

      const reviewRows = extracted.map((r) => toReviewRow(r, customers));
      setRows(reviewRows);
      onToast(
        "success",
        `Extracted ${reviewRows.length} row${reviewRows.length === 1 ? "" : "s"} for review.`
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Could not scan notebook image.";
      setScanError(msg);
      onToast("error", msg);
    } finally {
      setIsScanning(false);
    }
  };

  const optimizeImageForUpload = (
    dataUrl: string,
    origMime: string
  ): Promise<{ dataUrl: string; mimeType: string }> => {
    return new Promise((resolve) => {
      // Skip re-encoding if already reasonably compact (< ~1.5 MB base64)
      if (dataUrl.length < 2_000_000) {
        resolve({ dataUrl, mimeType: origMime || "image/jpeg" });
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxDim = 1600;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve({ dataUrl, mimeType: origMime || "image/jpeg" });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL("image/jpeg", 0.85);
        resolve({ dataUrl: compressed, mimeType: "image/jpeg" });
      };
      img.onerror = () => resolve({ dataUrl, mimeType: origMime || "image/jpeg" });
      img.src = dataUrl;
    });
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isImageExt = /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name);
    if (file.type && !file.type.startsWith("image/") && !isImageExt) {
      onToast("error", "Please select a valid image file (JPG, PNG, WEBP).");
      return;
    }

    const inferredMime =
      file.type && file.type.startsWith("image/") ? file.type : "image/jpeg";

    const reader = new FileReader();
    reader.onload = async () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (result) {
        const optimized = await optimizeImageForUpload(result, inferredMime);
        runGeminiScan(optimized.dataUrl, optimized.mimeType, result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleUseSampleImage = async () => {
    try {
      setIsScanning(true);
      setScanError(null);
      setPreviewUrl(SAMPLE_KHATA_PATH);
      const res = await fetch(SAMPLE_KHATA_PATH);
      if (!res.ok) throw new Error("Sample khata image could not be loaded.");
      const blob = await res.blob();
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Failed to read sample image."));
        reader.readAsDataURL(blob);
      });
      await runGeminiScan(base64, blob.type || "image/jpeg", SAMPLE_KHATA_PATH);
    } catch (err: unknown) {
      setIsScanning(false);
      setScanError(
        err instanceof Error ? err.message : "Failed to load sample notebook."
      );
    }
  };

  const updateRowField = (
    rowId: string,
    field: keyof Pick<
      EditableReviewRow,
      | "date"
      | "customerName"
      | "itemNote"
      | "creditAmount"
      | "paymentAmount"
      | "writtenRunningBalance"
    >,
    value: string
  ) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.rowId !== rowId) return row;
        const updated: EditableReviewRow = {
          ...row,
          [field]: value,
          cellConfidences: {
            ...row.cellConfidences,
            [field]: 1, // user verified/edited this cell
          },
        };
        if (field === "customerName") {
          updated.match = matchCustomerName(value, customers);
        }
        return updated;
      })
    );
  };

  const confirmAmbiguousMatch = (
    rowId: string,
    useMatchedCustomer: boolean,
    targetCustomer?: { id: string; name: string }
  ) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.rowId !== rowId) return row;
        if (useMatchedCustomer) {
          const id = targetCustomer?.id ?? row.match.matchedCustomerId;
          const name = targetCustomer?.name ?? row.match.matchedCustomerName;
          return {
            ...row,
            customerName: name || row.customerName,
            match: {
              ...row.match,
              status: "exact",
              matchedCustomerId: id,
              matchedCustomerName: name,
              userConfirmed: true,
              reason: `Confirmed match to "${name}"`,
            },
          };
        }
        return {
          ...row,
          match: {
            ...row.match,
            status: "new",
            matchedCustomerId: null,
            matchedCustomerName: null,
            userConfirmed: true,
            reason: `Will create new customer "${row.customerName}"`,
          },
        };
      })
    );
  };

  const toggleApproveRow = (rowId: string) => {
    setRows((prev) =>
      prev.map((r) => (r.rowId === rowId ? { ...r, approved: !r.approved } : r))
    );
  };

  const deleteRow = (rowId: string) => {
    setRows((prev) => prev.filter((r) => r.rowId !== rowId));
  };

  const addManualRow = () => {
    setRows((prev) => [...prev, createBlankReviewRow(customers)]);
  };

  const handleImport = () => {
    const approvedRows = rows.filter((r) => r.approved);
    if (approvedRows.length === 0) {
      onToast("error", "Approve at least one row to import.");
      return;
    }

    for (let i = 0; i < approvedRows.length; i++) {
      const r = approvedRows[i];
      if (!r.customerName.trim()) {
        onToast("error", `Row ${i + 1}: Customer name is required.`);
        return;
      }
      if (!r.date.trim()) {
        onToast("error", `Row ${i + 1}: Date is required.`);
        return;
      }
      const c = Number(r.creditAmount) || 0;
      const p = Number(r.paymentAmount) || 0;
      if (c <= 0 && p <= 0) {
        onToast(
          "error",
          `Row ${i + 1} (${r.customerName}): Enter either Credit or Payment > 0.`
        );
        return;
      }
    }

    onImportRows(approvedRows, "scan");
    setRows([]);
    setPreviewUrl(null);
    setPageNotes(null);
  };

  const approvedCount = rows.filter((r) => r.approved).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Scan Notebook Page
          </h1>
          <p className="text-sm text-slate-500">
            Upload or snap a handwritten khata page. We extract entries, check
            the math, and match customer names before saving.
          </p>
        </div>

        {(previewUrl || rows.length > 0) && (
          <button
            type="button"
            onClick={() => {
              setPreviewUrl(null);
              setRows([]);
              setScanError(null);
              setPageNotes(null);
            }}
            className="flex min-h-[42px] items-center gap-1.5 self-start rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Start New Scan</span>
          </button>
        )}
      </div>

      {/* Upload / Capture card */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div
          className={`rounded-2xl border border-slate-200 bg-white p-5 ${
            previewUrl ? "lg:col-span-5" : "lg:col-span-12"
          }`}
        >
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            className="hidden"
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />

          {previewUrl ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">
                  Notebook Photo Preview
                </span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-xs font-semibold text-[#0F7B4F] hover:underline"
                >
                  Change Photo
                </button>
              </div>
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                <img
                  src={previewUrl}
                  alt="Scanned khata notebook page"
                  referrerPolicy="no-referrer"
                  className="max-h-[420px] w-full object-contain"
                />
              </div>
              {pageNotes && (
                <p className="text-xs text-slate-500">
                  Page note: {pageNotes}
                </p>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/70 px-6 py-10 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0F7B4F]/10 text-[#0F7B4F]">
                <Camera className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-base font-semibold text-slate-900">
                Point your phone at a khata page
              </h2>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">
                Works with English, Roman Urdu, and Urdu numerals. Keep the
                page flat in good daylight for highest accuracy.
              </p>

              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="flex min-h-[46px] items-center gap-2 rounded-xl bg-[#0F7B4F] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0B633F]"
                >
                  <Camera className="h-4 w-4" />
                  <span>Take Photo</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex min-h-[46px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Upload className="h-4 w-4" />
                  <span>Upload Image</span>
                </button>
                <button
                  type="button"
                  onClick={handleUseSampleImage}
                  className="flex min-h-[46px] items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-2.5 text-sm font-semibold text-[#0F7B4F] hover:bg-emerald-100"
                >
                  <FileImage className="h-4 w-4" />
                  <span>Try Sample Khata Photo</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right column when scanning or reviewing */}
        {(isScanning || scanError || rows.length > 0) && (
          <div className="space-y-4 lg:col-span-7">
            {isScanning && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <div className="flex items-center gap-3">
                  <Loader2 className="h-5 w-5 animate-spin text-[#0F7B4F]" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      Reading handwriting and extracting ledger rows...
                    </p>
                    <p className="text-xs text-slate-500">
                      Checking dates, Urdu/English digits, and written running balances
                    </p>
                  </div>
                </div>
                <div className="mt-5 space-y-3">
                  {[1, 2, 3, 4].map((skeleton) => (
                    <div
                      key={skeleton}
                      className="h-10 w-full animate-pulse rounded-xl bg-slate-100"
                    />
                  ))}
                </div>
              </div>
            )}

            {scanError && !isScanning && (
              <div className="rounded-2xl border border-red-200 bg-red-50 p-5">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                  <div className="flex-1">
                    <h3 className="text-sm font-semibold text-red-800">
                      Notebook scan could not complete
                    </h3>
                    <p className="mt-1 text-sm text-red-700">{scanError}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={addManualRow}
                        className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-slate-800 border border-red-200 hover:bg-red-100/50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Enter Rows Manually</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Plain-code Auditor Summary Banner */}
            {!isScanning && auditReport && rows.length > 0 && (
              <div
                className={`rounded-2xl border p-4 ${
                  auditReport.issueCount > 0
                    ? "border-red-200 bg-red-50/70"
                    : "border-emerald-200 bg-emerald-50/60"
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-2.5">
                    {auditReport.issueCount > 0 ? (
                      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                    ) : (
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0F7B4F]" />
                    )}
                    <div>
                      <p
                        className={`text-sm font-semibold ${
                          auditReport.issueCount > 0
                            ? "text-red-800"
                            : "text-[#0F7B4F]"
                        }`}
                      >
                        Auditor: {auditReport.summaryText}
                      </p>
                      <p className="text-xs text-slate-600">
                        Yellow cells have low OCR confidence (&lt;75%). Red rows
                        have math, duplicate, or date issues.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <label
                      htmlFor="audit-mode"
                      className="text-xs font-medium text-slate-600"
                    >
                      Math check:
                    </label>
                    <select
                      id="audit-mode"
                      value={balanceMode}
                      onChange={(e) =>
                        setBalanceMode(
                          e.target.value as "auto" | "per_customer" | "cumulative"
                        )
                      }
                      className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800"
                    >
                      <option value="auto">Auto-detect</option>
                      <option value="per_customer">Per Customer</option>
                      <option value="cumulative">Page Cumulative</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* Ambiguous Name Matching Confirmation Box */}
            {!isScanning && ambiguousRows.length > 0 && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
                  <UserCheck className="h-4 w-4 shrink-0" />
                  <span>
                    Confirm {ambiguousRows.length} possible customer match
                    {ambiguousRows.length === 1 ? "" : "es"}
                  </span>
                </div>
                <div className="space-y-2">
                  {ambiguousRows.map((r) => (
                    <div
                      key={r.rowId}
                      className="flex flex-col justify-between gap-2 rounded-xl border border-amber-200 bg-white p-3 sm:flex-row sm:items-center"
                    >
                      <p className="text-sm font-medium text-slate-800">
                        {r.match.reason}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => confirmAmbiguousMatch(r.rowId, true)}
                          className="flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0F7B4F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B633F]"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          <span>Yes, {r.match.matchedCustomerName}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => confirmAmbiguousMatch(r.rowId, false)}
                          className="flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          <span>Keep as New</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Full-width Editable Review Table */}
      {!isScanning && rows.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Review & Edit Extracted Rows ({approvedCount} approved)
              </h2>
              <p className="text-xs text-slate-500">
                Edit any cell directly before importing to your ledger.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={addManualRow}
                className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Row</span>
              </button>
              <button
                type="button"
                onClick={handleImport}
                disabled={approvedCount === 0}
                className="flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0F7B4F] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0B633F] disabled:opacity-50"
              >
                <span>Import to Ledger ({approvedCount})</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                <tr>
                  <th className="w-12 px-3 py-3 text-center">Use</th>
                  <th className="w-36 px-3 py-3">Date</th>
                  <th className="w-48 px-3 py-3">Customer</th>
                  <th className="px-3 py-3">Item / Note</th>
                  <th className="w-28 px-3 py-3 text-right">Credit (Rs)</th>
                  <th className="w-28 px-3 py-3 text-right">Paid (Rs)</th>
                  <th className="w-32 px-3 py-3 text-right">Written Bal.</th>
                  <th className="w-12 px-3 py-3 text-center">Del</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => {
                  const rowIssues =
                    auditReport?.issues.filter((i) => i.targetId === row.rowId) ?? [];
                  const hasAuditError = rowIssues.length > 0;

                  const cellClass = (conf: number, hasFieldErr = false) => {
                    if (hasFieldErr) {
                      return "border-red-400 bg-red-50 text-red-900 focus:border-red-500";
                    }
                    if (conf < 0.75) {
                      return "border-amber-400 bg-amber-50 text-amber-950 focus:border-amber-500";
                    }
                    return "border-slate-200 bg-white text-slate-900 focus:border-[#0F7B4F]";
                  };

                  const hasDateErr = rowIssues.some(
                    (i) => i.type === "impossible_date"
                  );
                  const hasMathErr = rowIssues.some(
                    (i) => i.type === "math_mismatch"
                  );

                  return (
                    <tr
                      key={row.rowId}
                      className={`${
                        !row.approved
                          ? "bg-slate-50 opacity-60"
                          : hasAuditError
                            ? "bg-red-50/40"
                            : ""
                      }`}
                    >
                      <td className="px-3 py-2.5 text-center align-top">
                        <input
                          type="checkbox"
                          checked={row.approved}
                          onChange={() => toggleApproveRow(row.rowId)}
                          aria-label="Approve row for import"
                          className="mt-2.5 h-5 w-5 accent-[#0F7B4F]"
                        />
                      </td>

                      <td className="px-2 py-2.5 align-top">
                        <input
                          type="text"
                          value={row.date}
                          onChange={(e) =>
                            updateRowField(row.rowId, "date", e.target.value)
                          }
                          placeholder="YYYY-MM-DD"
                          className={`font-num min-h-[38px] w-full rounded-lg border px-2 text-xs focus:outline-none ${cellClass(
                            row.cellConfidences.date,
                            hasDateErr
                          )}`}
                        />
                        {row.cellConfidences.date < 0.75 && (
                          <span className="mt-0.5 block text-[10px] font-medium text-amber-700">
                            Low conf ({Math.round(row.cellConfidences.date * 100)}%)
                          </span>
                        )}
                      </td>

                      <td className="px-2 py-2.5 align-top">
                        <input
                          type="text"
                          value={row.customerName}
                          onChange={(e) =>
                            updateRowField(
                              row.rowId,
                              "customerName",
                              e.target.value
                            )
                          }
                          placeholder="Customer name"
                          className={`min-h-[38px] w-full rounded-lg border px-2 text-xs font-medium focus:outline-none ${cellClass(
                            row.cellConfidences.customerName
                          )}`}
                        />
                        <div className="mt-1 flex items-center justify-between gap-1 text-[10px]">
                          {row.match.status === "exact" ? (
                            <span className="font-medium text-[#0F7B4F]">
                              Linked: {row.match.matchedCustomerName}
                            </span>
                          ) : row.match.status === "ambiguous" ? (
                            <span className="font-semibold text-amber-700">
                              Match? {row.match.matchedCustomerName}
                            </span>
                          ) : (
                            <span className="text-slate-500">New customer</span>
                          )}
                        </div>
                      </td>

                      <td className="px-2 py-2.5 align-top">
                        <input
                          type="text"
                          value={row.itemNote}
                          onChange={(e) =>
                            updateRowField(row.rowId, "itemNote", e.target.value)
                          }
                          placeholder="Item or note"
                          className={`min-h-[38px] w-full rounded-lg border px-2 text-xs focus:outline-none ${cellClass(
                            row.cellConfidences.itemNote
                          )}`}
                        />
                        {rowIssues.map((iss) => (
                          <p
                            key={iss.id}
                            className="mt-1 flex items-start gap-1 text-[11px] font-medium text-red-700"
                          >
                            <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                            <span>{iss.message}</span>
                          </p>
                        ))}
                        {row.unreadableReason && (
                          <p className="mt-1 text-[11px] text-amber-700">
                            OCR note: {row.unreadableReason}
                          </p>
                        )}
                      </td>

                      <td className="px-2 py-2.5 align-top">
                        <input
                          type="number"
                          min="0"
                          value={row.creditAmount}
                          onChange={(e) =>
                            updateRowField(
                              row.rowId,
                              "creditAmount",
                              e.target.value
                            )
                          }
                          placeholder="0"
                          className={`font-num min-h-[38px] w-full rounded-lg border px-2 text-right text-xs focus:outline-none ${cellClass(
                            row.cellConfidences.creditAmount
                          )}`}
                        />
                      </td>

                      <td className="px-2 py-2.5 align-top">
                        <input
                          type="number"
                          min="0"
                          value={row.paymentAmount}
                          onChange={(e) =>
                            updateRowField(
                              row.rowId,
                              "paymentAmount",
                              e.target.value
                            )
                          }
                          placeholder="0"
                          className={`font-num min-h-[38px] w-full rounded-lg border px-2 text-right text-xs focus:outline-none ${cellClass(
                            row.cellConfidences.paymentAmount
                          )}`}
                        />
                      </td>

                      <td className="px-2 py-2.5 align-top">
                        <input
                          type="number"
                          value={row.writtenRunningBalance}
                          onChange={(e) =>
                            updateRowField(
                              row.rowId,
                              "writtenRunningBalance",
                              e.target.value
                            )
                          }
                          placeholder="—"
                          className={`font-num min-h-[38px] w-full rounded-lg border px-2 text-right text-xs focus:outline-none ${cellClass(
                            row.cellConfidences.writtenRunningBalance,
                            hasMathErr
                          )}`}
                        />
                        {hasMathErr &&
                          rowIssues.find((i) => i.expectedValue !== undefined) && (
                            <span className="mt-0.5 block text-right text-[10px] font-semibold text-red-700">
                              Should be{" "}
                              {formatPKR(
                                rowIssues.find(
                                  (i) => i.expectedValue !== undefined
                                )!.expectedValue!
                              )}
                            </span>
                          )}
                      </td>

                      <td className="px-2 py-2.5 text-center align-top">
                        <button
                          type="button"
                          onClick={() => deleteRow(row.rowId)}
                          aria-label="Delete scanned row"
                          className="mt-0.5 inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-400 hover:bg-red-100 hover:text-red-700"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
