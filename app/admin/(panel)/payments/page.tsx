"use client";
import Link from "next/link";
import { ArrowLeft, ChevronDown, RefreshCw, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Payment = {
  id: number; order_id: number | null; order_number: string | null;
  customer_name: string | null; provider: string | null; ref_id: string | null;
  amount: number | string; status: string | null; created_at: string | null; paid_at: string | null;
};
const statuses: Record<string, string> = {
  SUCCESS: "موفق", PENDING: "در انتظار", FAILED: "ناموفق", CANCELLED: "لغوشده", REFUNDED: "برگشت وجه",
};
const formatNumber = new Intl.NumberFormat("fa-IR");
const formatDate = (value: string | null) => value && !Number.isNaN(Date.parse(value))
  ? new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "—";

export default function PaymentsPage() {
  const [rows, setRows] = useState<Payment[]>([]);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const request = useRef<AbortController | null>(null);

  const load = useCallback(async (nextPage: number) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/v1/admin/records/payments?page=${nextPage}&limit=30`, {
        cache: "no-store", signal: controller.signal,
      });
      const result = await response.json();
      if (!response.ok || !Array.isArray(result.items)) throw new Error(result.error || "دریافت تراکنش‌ها ممکن نشد.");
      if (controller.signal.aborted) return;
      setRows((current) => nextPage === 1 ? result.items
        : [...new Map([...current, ...result.items].map((row: Payment) => [row.id, row])).values()]);
      setPage(nextPage);
      setHasNext(Boolean(result.hasNext));
    } catch (problem) {
      if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : "دریافت تراکنش‌ها ممکن نشد.");
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => { void load(1); });
    return () => {
      window.cancelAnimationFrame(frame);
      request.current?.abort();
    };
  }, [load]);

  const currentRows = useMemo(() => {
    const term = query.trim().toLowerCase();
    return rows.filter(row => (!status || row.status === status) &&
      (!term || [row.id, row.order_id, row.order_number, row.customer_name, row.provider, row.ref_id, row.amount]
        .some(value => String(value ?? "").toLowerCase().includes(term))));
  }, [rows, query, status]);

  return <div dir="rtl">
    <header className="fst-page-heading">
      <div><small>FERTINI / PAYMENTS</small><h1>تراکنش‌ها</h1><p>پرداخت‌های ثبت‌شده و سفارش مرتبط؛ این صفحه فقط برای مشاهده است.</p></div>
      <button className="fst-btn min-h-11" type="button" onClick={() => void load(1)} disabled={busy}>
        <RefreshCw size={16} aria-hidden="true"/> بازخوانی
      </button>
    </header>
    <div className="fst-card mb-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_12rem]">
      <label className="fst-field min-w-0">
        جست‌وجو در تراکنش‌های بارگذاری‌شده
        <span className="flex items-center gap-2"><Search size={17} className="shrink-0 text-zinc-500" aria-hidden="true"/>
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="شماره سفارش، مشتری یا شناسه پرداخت" /></span>
      </label>
      <label className="fst-field">وضعیت پرداخت
        <select value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">همه</option>
          {Object.entries(statuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
    </div>
    {error && <p className="fst-error mb-4" role="alert">{error}</p>}
    <section className="grid gap-3" aria-label="فهرست تراکنش‌ها" aria-busy={busy}>
      {currentRows.map((row) => {
        const label = statuses[row.status || ""] || row.status || "نامشخص";
        const pill = row.status === "SUCCESS" ? "bg-emerald-50 text-emerald-800"
          : row.status === "FAILED" ? "bg-rose-50 text-rose-800" : "bg-zinc-100 text-zinc-700";
        return <details key={row.id} className="group rounded-xl border border-zinc-200 bg-white">
          <summary className="grid min-h-16 cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
            <span className="min-w-0">
              <strong className="block break-words text-sm">سفارش {row.order_number ?? row.order_id ?? "—"}</strong>
              <small className="mt-1 block break-words text-xs text-zinc-600">{row.customer_name || "نامشخص"}</small>
            </span>
            <span className="flex flex-wrap items-center justify-end gap-x-2 gap-y-1">
              <span className={`rounded-md px-2 py-1 text-xs font-medium ${pill}`}>{label}</span>
              <strong className="text-sm">{formatNumber.format(Number(row.amount || 0))} تومان</strong>
              <ChevronDown size={16} aria-hidden="true" className="hidden text-zinc-500 transition-transform group-open:rotate-180 min-[380px]:block"/>
            </span>
          </summary>
          <div className="border-t border-zinc-100 px-4 py-3">
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <div><dt className="text-xs text-zinc-600">شناسه تراکنش</dt><dd className="break-all">{formatNumber.format(row.id)}</dd></div>
              <div><dt className="text-xs text-zinc-600">شناسه پیگیری</dt><dd className="break-all">{row.ref_id || "—"}</dd></div>
              <div><dt className="text-xs text-zinc-600">درگاه</dt><dd className="break-all">{row.provider || "—"}</dd></div>
              <div><dt className="text-xs text-zinc-600">ثبت یا پرداخت</dt><dd>{formatDate(row.paid_at || row.created_at)}</dd></div>
            </dl>
            {row.order_id ? <Link className="fst-btn mt-4 min-h-11" href={`/admin/orders?openOrder=${row.order_id}`}>
              جزئیات سفارش <ArrowLeft size={15} aria-hidden="true"/>
            </Link> : null}
          </div>
        </details>;
      })}
      {!currentRows.length && !busy && !error && <p className="fst-empty">در موارد بارگذاری‌شده تراکنشی با این فیلتر پیدا نشد.</p>}
      {busy && <p className="fst-empty" role="status">در حال دریافت تراکنش‌ها…</p>}
      {hasNext && <button className="fst-btn min-h-11 w-full" type="button" disabled={busy} onClick={() => void load(page + 1)}>
        نمایش تراکنش‌های بیشتر
      </button>}
    </section>
    <p className="fst-notice mt-4">تراکنش موفق آزمایشی به معنی فروش واقعی نیست. وضعیت پرداخت از این صفحه تغییر نمی‌کند.</p>
  </div>;
}
