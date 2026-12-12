import { useState, useMemo } from "react";
import type { Transaction } from "../types";
import { formatPKR, offsetDaysISO } from "../lib/format";

interface CashflowChartProps {
  transactions: Transaction[];
}

interface DayBucket {
  date: string;
  label: string;
  credit: number;
  payment: number;
}

export function CashflowChart({ transactions }: CashflowChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const buckets = useMemo<DayBucket[]>(() => {
    const map = new Map<string, { credit: number; payment: number }>();
    const list: DayBucket[] = [];
    for (let offset = -29; offset <= 0; offset++) {
      const iso = offsetDaysISO(offset);
      const dt = new Date(iso + "T00:00:00");
      const label = dt.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
      });
      map.set(iso, { credit: 0, payment: 0 });
      list.push({ date: iso, label, credit: 0, payment: 0 });
    }

    for (const tx of transactions) {
      const entry = map.get(tx.date);
      if (entry) {
        entry.credit += tx.credit;
        entry.payment += tx.payment;
      }
    }

    return list.map((item) => {
      const val = map.get(item.date)!;
      return { ...item, credit: val.credit, payment: val.payment };
    });
  }, [transactions]);

  const maxVal = useMemo(() => {
    let m = 1000;
    for (const b of buckets) {
      if (b.credit > m) m = b.credit;
      if (b.payment > m) m = b.payment;
    }
    return m;
  }, [buckets]);

  const totals = useMemo(() => {
    return buckets.reduce(
      (acc, b) => ({
        credit: acc.credit + b.credit,
        payment: acc.payment + b.payment,
      }),
      { credit: 0, payment: 0 }
    );
  }, [buckets]);

  const activeBucket = hoveredIdx !== null ? buckets[hoveredIdx] : null;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Last 30 Days: Credit Given vs Payments Received
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Daily udhaar issued compared against cash & digital jama collected
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-amber-500" />
            <span className="text-slate-600">Credit:</span>
            <span className="font-num font-semibold text-slate-900">
              {formatPKR(totals.credit)}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-[#0F7B4F]" />
            <span className="text-slate-600">Received:</span>
            <span className="font-num font-semibold text-[#0F7B4F]">
              {formatPKR(totals.payment)}
            </span>
          </div>
        </div>
      </div>

      {/* Selected day details */}
      <div className="mt-3 flex min-h-[24px] items-center justify-between text-xs text-slate-600">
        {activeBucket ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-semibold text-slate-900">{activeBucket.label}</span>
            <span>
              Credit: <strong className="font-num text-amber-700">{formatPKR(activeBucket.credit)}</strong>
            </span>
            <span>
              Received: <strong className="font-num text-[#0F7B4F]">{formatPKR(activeBucket.payment)}</strong>
            </span>
          </div>
        ) : (
          <span className="text-slate-400">Tap or hover any day bar to inspect amounts</span>
        )}
      </div>

      {/* 30-day bar chart */}
      <div className="mt-3">
        <div
          className="grid h-44 grid-cols-30 items-end gap-1 border-b border-slate-200 pb-1"
          style={{ gridTemplateColumns: "repeat(30, minmax(0, 1fr))" }}
          onMouseLeave={() => setHoveredIdx(null)}
        >
          {buckets.map((bucket, idx) => {
            const creditPct = bucket.credit > 0 ? Math.max(6, Math.round((bucket.credit / maxVal) * 100)) : 0;
            const payPct = bucket.payment > 0 ? Math.max(6, Math.round((bucket.payment / maxVal) * 100)) : 0;
            const isActive = hoveredIdx === idx;

            return (
              <button
                key={bucket.date}
                type="button"
                onMouseEnter={() => setHoveredIdx(idx)}
                onFocus={() => setHoveredIdx(idx)}
                onClick={() => setHoveredIdx(idx)}
                aria-label={`${bucket.label}: Credit ${formatPKR(bucket.credit)}, Received ${formatPKR(bucket.payment)}`}
                className={`group flex h-full items-end justify-center gap-[1px] rounded-t px-[1px] transition-colors focus:outline-none ${
                  isActive ? "bg-slate-100" : "hover:bg-slate-50"
                }`}
              >
                <div
                  style={{ height: `${creditPct}%` }}
                  className={`w-1/2 rounded-t-[2px] transition-all ${
                    creditPct === 0
                      ? "bg-transparent"
                      : isActive
                        ? "bg-amber-600"
                        : "bg-amber-400"
                  }`}
                />
                <div
                  style={{ height: `${payPct}%` }}
                  className={`w-1/2 rounded-t-[2px] transition-all ${
                    payPct === 0
                      ? "bg-transparent"
                      : isActive
                        ? "bg-[#0B633F]"
                        : "bg-[#0F7B4F]"
                  }`}
                />
              </button>
            );
          })}
        </div>

        <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
          <span>{buckets[0]?.label}</span>
          <span>{buckets[14]?.label}</span>
          <span>Today</span>
        </div>
      </div>
    </div>
  );
}
