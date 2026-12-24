import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatPlanDuration } from "@/lib/plan-display";

export const metadata = {
  title: "Frequently Asked Questions | ScoreDash",
  description: "Answers to common questions about ScoreDash subscriptions, predictions, payments, and refunds.",
};

export const dynamic = "force-dynamic";

async function getPlanDurations() {
  try {
    const plans = await prisma.subscriptionPlan.findMany({
      where: { isActive: true },
      orderBy: { displayOrder: "asc" },
      select: { name: true, durationHours: true, durationValue: true, durationUnit: true },
    });
    return plans.map((plan) => `${plan.name}: ${formatPlanDuration(plan)}`);
  } catch (error) {
    console.warn(
      "[faq] Unable to load subscription plan durations:",
      error instanceof Error ? error.message.slice(0, 300) : String(error)
    );
    return [];
  }
}

export default async function FAQPage() {
  const planDurations = await getPlanDurations();

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <header className="mb-8">
        <h1 className="text-3xl font-black">Frequently Asked Questions</h1>
        <p className="mt-2 text-sm text-sd-muted">Answers about subscriptions, predictions, payments, and account access.</p>
      </header>

      <div className="space-y-3">
        <details className="rounded-2xl border border-sd-border bg-sd-card p-4">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">What do I get with a VIP subscription?</summary>
          <p className="mt-2 text-sm leading-relaxed text-sd-muted">Each plan&apos;s configured benefits are listed on its card. Benefits and access duration may differ by plan.</p>
        </details>
        <details className="rounded-2xl border border-sd-border bg-sd-card p-4">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">How long do the subscription plans last?</summary>
          <p className="mt-2 text-sm leading-relaxed text-sd-muted">
            {planDurations.length > 0
              ? planDurations.join(" · ")
              : "Plan durations are shown on the subscription cards when plans are available."}
          </p>
        </details>
        <details className="rounded-2xl border border-sd-border bg-sd-card p-4">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">How do I access VIP predictions?</summary>
          <p className="mt-2 text-sm leading-relaxed text-sd-muted">Create an account or log in, select a plan, and complete checkout. VIP access is granted after successful payment verification.</p>
        </details>
        <details className="rounded-2xl border border-sd-border bg-sd-card p-4">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">Which payment methods can I use?</summary>
          <p className="mt-2 text-sm leading-relaxed text-sd-muted">Available payment providers and channels depend on your country. Checkout displays the options currently supported for your selection.</p>
        </details>
        <details className="rounded-2xl border border-sd-border bg-sd-card p-4">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">Can I access free predictions?</summary>
          <p className="mt-2 text-sm leading-relaxed text-sd-muted">Yes. Published free predictions are available to browse without registration.</p>
        </details>
        <details className="rounded-2xl border border-sd-border bg-sd-card p-4">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">Are football predictions guaranteed to win?</summary>
          <p className="mt-2 text-sm leading-relaxed text-sd-muted">No. Predictions are informational, football outcomes are uncertain, and no result or return is guaranteed.</p>
        </details>
        <details className="rounded-2xl border border-sd-border bg-sd-card p-4">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">What happens when my subscription expires?</summary>
          <p className="mt-2 text-sm leading-relaxed text-sd-muted">VIP access ends when the subscription expires. A new verified purchase while access is active is scheduled to begin after the current subscription ends.</p>
        </details>
        <details className="rounded-2xl border border-sd-border bg-sd-card p-4">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">Do subscriptions renew automatically? What about refunds?</summary>
          <p className="mt-2 text-sm leading-relaxed text-sd-muted">
            Unless checkout says otherwise, subscriptions are fixed-period purchases and do not automatically renew. Refund requests are considered for verified duplicate payments, paid access not delivered, processing errors, or where required by law.{" "}
            <Link href="/terms-and-conditions" className="text-sd-green underline">Read the Terms and Conditions</Link>.
          </p>
        </details>
      </div>
    </div>
  );
}
