"use client";
import { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useRegional } from "@/lib/geo/regional-context";

export default function PaymentResultPage() {
  const sp = useSearchParams();
  const router = useRouter();
  const { formatCurrency, formatDateTime, timezone } = useRegional();
  const ref = sp.get("ref") || sp.get("reference") || sp.get("trxref");
  const urlProvider = sp.get("provider");
  const [status, setStatus] = useState<string>("PENDING");
  const [detail, setDetail] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ref) return;
    const refValue: string = ref;
    let timer: any;
    let tries = 0;
    async function poll() {
      tries++;
      try {
        const r = await fetch(`/api/payments/${encodeURIComponent(refValue)}/status`);
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "Failed to fetch status");
        const st = j.payment?.status || "PENDING";
        setStatus(st);
        setDetail(j);
        if (st === "SUCCESSFUL") return;
        if (["FAILED", "CANCELLED", "ABANDONED", "REVERSED", "REFUNDED", "EXPIRED"].includes(st)) return;
      } catch (e: any) { setError(e.message); }
      if (tries < 60) timer = setTimeout(poll, 3000);
    }
    async function verifyPaystackReturn() {
      if (urlProvider === "PAYSTACK") {
        try {
          const response = await fetch("/api/payments/paystack/callback", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ reference: refValue }),
          });
          const result = await response.json();
          if (response.status === 404 || response.status === 403 || response.status >= 500) {
            setError(result.error || "Unable to verify this payment reference.");
            return;
          }
          if (!response.ok && response.status !== 202 && response.status !== 400) {
            setError(result.error || "Unable to verify payment right now.");
            return;
          }
        } catch (e: any) {
          setError(e.message || "Unable to verify payment right now.");
        }
      }
      poll();
    }
    verifyPaystackReturn();
    return () => clearTimeout(timer);
  }, [ref, urlProvider]);

  if (!ref) return <div className="max-w-md mx-auto px-4 py-10 text-sm">Missing reference.</div>;

  const isSuccess = status === "SUCCESSFUL";
  const isFailed = ["FAILED", "CANCELLED", "ABANDONED", "REVERSED", "REFUNDED", "EXPIRED"].includes(status);
  const providerLabel = detail?.payment?.provider || urlProvider || "KORA";

  return (
    <div className="max-w-md mx-auto px-4 py-10">
      <h1 className="text-2xl font-black">Payment status</h1>
      <p className="text-sm text-sd-muted break-all">Reference: {ref}</p>

      <div className={`mt-6 rounded-2xl border p-6 text-center ${isSuccess ? "bg-emerald-500/10 border-emerald-500/20" : isFailed ? "bg-red-500/10 border-red-500/20" : "bg-sd-card border-sd-border"}`}>
        {isSuccess ? (
          <>
            <div className="text-4xl">✓</div>
            <div className="font-black mt-2 text-emerald-400">Payment successful</div>
            <p className="text-sm text-sd-muted mt-1">VIP activated. Your predictions are now unlocked.</p>
            {detail?.payment && (
              <div className="mt-4 rounded-xl bg-sd-bg border border-sd-border p-3 text-xs text-left space-y-1">
                <div className="flex justify-between"><span className="text-sd-muted">Provider:</span> <span className="font-bold text-emerald-400">{providerLabel}</span></div>
                <div className="flex justify-between"><span className="text-sd-muted">Amount paid:</span> <span className="font-bold text-white">{formatCurrency(detail.payment.amount, detail.payment.currency)} ({detail.payment.currency})</span></div>
                {detail.payment.countryCode && <div className="flex justify-between"><span className="text-sd-muted">Country:</span> <span>{detail.payment.countryCode}</span></div>}
                {(detail.payment.paymentChannel || detail.payment.paymentMethod) && (
                  <div className="flex justify-between"><span className="text-sd-muted">Channel:</span> <span>{detail.payment.paymentChannel || detail.payment.paymentMethod}</span></div>
                )}
                {detail.payment.paidAt && <div className="flex justify-between"><span className="text-sd-muted">Paid at:</span> <span>{formatDateTime(detail.payment.paidAt)} ({timezone})</span></div>}
              </div>
            )}
            <Link href="/" className="mt-4 inline-block bg-sd-green text-sd-bg font-bold px-6 py-2 rounded-full">View predictions</Link>
            {detail?.subscription && <div className="text-xs text-sd-muted mt-2">Expires: {formatDateTime(detail.subscription.expiresAt)} ({timezone})</div>}
          </>
        ) : isFailed ? (
          <>
            <div className="text-4xl">✕</div>
            <div className="font-black mt-2 text-red-400">Payment {status.toLowerCase()}</div>
            <p className="text-sm text-sd-muted mt-1">No subscription was activated. You can retry.</p>
            <Link href="/checkout" className="mt-4 inline-block bg-white text-sd-bg font-bold px-6 py-2 rounded-full">Try again</Link>
          </>
        ) : (
          <>
            <div className="animate-pulse text-4xl">⏳</div>
            <div className="font-bold mt-2">Awaiting verification ({providerLabel})</div>
            <p className="text-sm text-sd-muted mt-1">
              {providerLabel === "PAYSTACK"
                ? "Confirming your payment with Paystack. This page will update automatically once verified."
                : "Complete the prompt on your phone. This page will update automatically."}
            </p>
            <div className="text-xs text-sd-muted mt-2">Status: {status}</div>
          </>
        )}
        {error && <div className="text-xs text-red-400 mt-3">{error}</div>}
      </div>

      <div className="text-xs text-sd-muted mt-4 text-center">Do not pay twice — refresh is safe and will not create a duplicate transaction.</div>
    </div>
  );
}
