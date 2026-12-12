import { useCallback, useEffect, useState } from "react";
import {
  X,
  MessageCircle,
  Copy,
  RefreshCw,
  AlertTriangle,
  Check,
} from "lucide-react";
import type {
  BehaviorAssessment,
  Customer,
  ReminderLanguage,
  ShopSettings,
} from "../types";
import { formatPKPhoneForWhatsApp, formatPKR } from "../lib/format";

interface ReminderModalProps {
  open: boolean;
  customer: Customer | null;
  assessment: BehaviorAssessment | null;
  settings: ShopSettings;
  onClose: () => void;
  onToast: (type: "success" | "error" | "info", message: string) => void;
}

function buildFallbackReminder(
  shopName: string,
  customerName: string,
  balance: number,
  language: ReminderLanguage,
  score: BehaviorAssessment["score"],
  paymentDetails?: string
): string {
  const amt = formatPKR(balance);
  const payLine = paymentDetails?.trim() ? ` (${paymentDetails.trim()})` : "";
  if (language === "urdu") {
    if (score === "At Risk") {
      return `السلام علیکم ${customerName}، امید ہے آپ خیریت سے ہوں گے۔ ${shopName} پر آپ کا بقایا کھاتہ ${amt} کافی دنوں سے واجب الادا ہے۔ براہِ کرم جلد ادائیگی کر دیں یا واپسی کی تاریخ بتا دیں${payLine}۔ شکریہ۔`;
    }
    return `السلام علیکم ${customerName}، امید ہے آپ خیریت سے ہوں گے۔ ${shopName} پر آپ کے ذمے ${amt} بقایا ہیں${payLine}۔ جب آسانی ہو ادائیگی کر دیں۔ شکریہ!`;
  }
  if (language === "english") {
    if (score === "At Risk") {
      return `Assalam-o-Alaikum ${customerName}, this is a respectful reminder from ${shopName} regarding your pending balance of ${amt}. Kindly arrange payment soon${payLine} or let us know when we can expect it. Thank you.`;
    }
    if (score === "Reliable") {
      return `Assalam-o-Alaikum ${customerName}, hope you are doing well! Thank you for always being a valued regular at ${shopName}. Just a gentle note that your current balance is ${amt}${payLine} whenever convenient. JazakAllah!`;
    }
    return `Assalam-o-Alaikum ${customerName}, hope you are well. A friendly reminder from ${shopName} that your current khata balance is ${amt}${payLine}. Please settle when convenient. Thank you!`;
  }
  // Roman Urdu
  if (score === "At Risk") {
    return `Assalam-o-Alaikum ${customerName}, umeed hai aap khairiyat se honge. ${shopName} par aap ka ${amt} ka udhaar kaafi din se pending hai. Meherbani farma kar jald adaigi kar dein ya date confirm kar dein${payLine}. Shukriya.`;
  }
  if (score === "Reliable") {
    return `Assalam-o-Alaikum ${customerName}, umeed hai aap theek honge! Aap hamesha waqt par hisaab clear karte hain. Bas yaad dihani ke liye ke ${shopName} par aap ka baqaya ${amt} hai${payLine}, jab sahulat ho bhej dijiye ga. Shukriya!`;
  }
  return `Assalam-o-Alaikum ${customerName}, umeed hai aap khairiyat se honge. ${shopName} par aap ke khate mein ${amt} baqaya hain${payLine}. Jab aasani ho adaigi kar dein. JazakAllah!`;
}

export function ReminderModal({
  open,
  customer,
  assessment,
  settings,
  onClose,
  onToast,
}: ReminderModalProps) {
  const [language, setLanguage] = useState<ReminderLanguage>("roman_urdu");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const generateReminder = useCallback(
    async (lang: ReminderLanguage) => {
      if (!customer || !assessment) return;
      setLoading(true);
      setAiError(null);

      try {
        const res = await fetch("/api/ai/reminder", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            shopName: settings.shopName,
            customerName: customer.name,
            balance: Math.max(0, assessment.currentBalance),
            language: lang,
            behaviorScore: assessment.score,
            daysSinceLastPayment: assessment.daysSinceLastPayment,
            paymentDetails: settings.paymentAccountLabel,
          }),
        });
        const data = (await res.json()) as { message?: string; error?: string };
        if (!res.ok || !data.message) {
          throw new Error(data.error || "Could not generate reminder.");
        }
        setMessage(data.message);
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : "AI reminder service unavailable.";
        setAiError(
          `${msg} Loaded an editable standard template below so you can still send.`
        );
        setMessage(
          buildFallbackReminder(
            settings.shopName,
            customer.name,
            Math.max(0, assessment.currentBalance),
            lang,
            assessment.score,
            settings.paymentAccountLabel
          )
        );
      } finally {
        setLoading(false);
      }
    },
    [customer, assessment, settings.shopName, settings.paymentAccountLabel]
  );

  useEffect(() => {
    if (open && customer && assessment) {
      generateReminder(language);
    }
  }, [open, customer, assessment, language, generateReminder]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || !customer || !assessment) return null;

  const waPhone = formatPKPhoneForWhatsApp(customer.phone);
  const waHref = waPhone
    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      onToast("success", "Reminder copied to clipboard.");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast("error", "Could not access clipboard. Select text and copy manually.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-4 backdrop-blur-xs sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reminder-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between border-b border-slate-100 pb-4">
          <div>
            <h3 id="reminder-modal-title" className="text-lg font-semibold text-slate-900">
              Send Payment Reminder
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {customer.name} ·{" "}
              <span className="font-num font-semibold text-slate-800">
                {formatPKR(Math.max(0, assessment.currentBalance))}
              </span>{" "}
              · Tone: <span className="font-medium">{assessment.score}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Language selector */}
        <div className="mt-4 flex items-center justify-between gap-2">
          <div className="grid flex-1 grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
            {(
              [
                { key: "roman_urdu", label: "Roman Urdu" },
                { key: "english", label: "English" },
                { key: "urdu", label: "اردو" },
              ] as Array<{ key: ReminderLanguage; label: string }>
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setLanguage(opt.key)}
                className={`min-h-[38px] rounded-lg px-2 text-xs font-semibold transition-colors ${
                  language === opt.key
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => generateReminder(language)}
            aria-label="Regenerate message"
            className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Rewrite</span>
          </button>
        </div>

        {aiError && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{aiError}</span>
          </div>
        )}

        <div className="mt-4">
          {loading ? (
            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="h-3.5 w-3/4 animate-pulse rounded bg-slate-200" />
              <div className="h-3.5 w-full animate-pulse rounded bg-slate-200" />
              <div className="h-3.5 w-5/6 animate-pulse rounded bg-slate-200" />
              <div className="h-3.5 w-1/2 animate-pulse rounded bg-slate-200" />
            </div>
          ) : (
            <textarea
              rows={5}
              dir={language === "urdu" ? "rtl" : "ltr"}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-xl border border-slate-200 p-3.5 text-sm leading-relaxed text-slate-900 focus:border-[#0F7B4F] focus:outline-none focus:ring-2 focus:ring-[#0F7B4F]/20"
            />
          )}
          <p className="mt-1.5 text-xs text-slate-500">
            {waPhone
              ? `WhatsApp target: +${waPhone}`
              : "No customer mobile number saved — WhatsApp will let you pick a contact."}
          </p>
        </div>

        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={handleCopy}
            disabled={loading || !message.trim()}
            className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {copied ? (
              <Check className="h-4 w-4 text-[#0F7B4F]" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>

          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className={`flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#0F7B4F] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0B633F] ${
              loading || !message.trim() ? "pointer-events-none opacity-50" : ""
            }`}
          >
            <MessageCircle className="h-4 w-4" />
            <span>Open in WhatsApp</span>
          </a>
        </div>
      </div>
    </div>
  );
}
