import { useState } from "react";
import {
  Camera,
  ShieldCheck,
  MessageCircle,
  ArrowRight,
  BookOpen,
} from "lucide-react";
import type { ShopSettings } from "../types";

interface OnboardingViewProps {
  settings: ShopSettings;
  onStartDemo: (shopName: string) => void;
  onStartEmpty: (shopName: string) => void;
}

export function OnboardingView({
  settings,
  onStartDemo,
  onStartEmpty,
}: OnboardingViewProps) {
  const [shopName, setShopName] = useState(settings.shopName);
  const [imgFailed, setImgFailed] = useState(false);

  const steps = [
    {
      num: "01",
      title: "Scan",
      description:
        "Point your phone at any paper khata page or speak daily udhaar in Roman Urdu.",
      icon: Camera,
    },
    {
      num: "02",
      title: "Check",
      description:
        "Automatic math checks spot wrong balances, duplicate entries, and name variations.",
      icon: ShieldCheck,
    },
    {
      num: "03",
      title: "Collect",
      description:
        "See overdue accounts at a glance and open polite Urdu or English reminders in WhatsApp.",
      icon: MessageCircle,
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F7B4F] text-white">
              <BookOpen className="h-5 w-5" />
            </div>
            <span className="font-display text-lg font-bold tracking-tight text-slate-900">
              KhataLens
            </span>
          </div>
          <span className="text-xs font-medium text-slate-500">
            Digital Udhaar Register
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:py-12">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
          <div className="flex flex-col justify-between space-y-6 lg:col-span-7">
            <div className="space-y-4">
              <p className="text-sm font-semibold text-[#0F7B4F]">
                Built for kiryana, tailor, hardware, and pharmacy counters
              </p>
              <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance] sm:text-4xl lg:text-[42px] lg:leading-[1.12]">
                Point your phone at the old notebook. Get a digital business back.
              </h1>
              <p className="max-w-2xl text-base leading-relaxed text-slate-600">
                Keep your paper khata habits without losing money to missing pages or
                addition mistakes. Digitize pages in seconds, verify every Rupee, and
                collect udhaar faster on WhatsApp.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
              <label
                htmlFor="onboarding-shop-name"
                className="block text-sm font-medium text-slate-700"
              >
                Your Shop Name
              </label>
              <input
                id="onboarding-shop-name"
                type="text"
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                placeholder="e.g. Bismillah Kiryana & General Store"
                className="mt-2 min-h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-base text-slate-900 focus:border-[#0F7B4F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F7B4F]/20"
              />

              <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() =>
                    onStartDemo(shopName.trim() || settings.shopName)
                  }
                  className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#0F7B4F] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#0B633F] whitespace-nowrap"
                >
                  <span>Load Demo Shop (8 Customers)</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onStartEmpty(shopName.trim() || settings.shopName)
                  }
                  className="flex min-h-[48px] items-center justify-center rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                >
                  Start Empty Ledger
                </button>
              </div>
              <p className="mt-3 text-xs text-slate-500">
                Your data saves automatically in this browser. No account or password needed.
              </p>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="relative h-64 overflow-hidden rounded-2xl border border-slate-200 bg-emerald-950 lg:h-full lg:min-h-[360px]">
              {!imgFailed ? (
                <img
                  src="/src/assets/images/onboarding_shop_hero_1797066267691.jpg"
                  alt="Pakistani kiryana shop counter with a handwritten credit ledger notebook beside a smartphone"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#0F7B4F] to-emerald-950 p-6 text-center text-white">
                  <BookOpen className="h-12 w-12 opacity-80" />
                  <p className="mt-3 font-display text-lg font-semibold">
                    Paper Khata to Digital Ledger
                  </p>
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/15 to-transparent" />
              <div className="absolute right-5 bottom-5 left-5 text-white">
                <p className="text-xs font-medium text-emerald-200">
                  PKR Ledger · Urdu & English OCR
                </p>
                <p className="mt-1 text-base font-semibold">
                  From handwritten pages to verified customer balances in one minute.
                </p>
              </div>
            </div>
          </div>
        </div>

        <section className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
          {steps.map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.num}
                className="rounded-2xl border border-slate-200 bg-white p-5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-num text-xs font-semibold text-[#0F7B4F]">
                    {step.num}. {step.title}
                  </span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F7B4F]/10 text-[#0F7B4F]">
                    <Icon className="h-4 w-4" />
                  </div>
                </div>
                <h2 className="mt-3 text-base font-semibold text-slate-900">
                  {step.title}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {step.description}
                </p>
              </div>
            );
          })}
        </section>
      </main>
    </div>
  );
}
