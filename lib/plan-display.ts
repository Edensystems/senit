export function formatPlanDuration(plan: {
  durationHours: number;
  durationValue?: number | null;
  durationUnit?: string | null;
}): string {
  if (plan.durationValue != null && plan.durationUnit) {
    const unit = plan.durationUnit.toLowerCase().replace(/s$/, "");
    return `${plan.durationValue} ${unit}${plan.durationValue === 1 ? "" : "s"}`;
  }
  if (plan.durationHours === 24) return "1 day";
  if (plan.durationHours === 168) return "7 days";
  if (plan.durationHours === 720) return "1 month";
  if (plan.durationHours % 24 === 0) return `${plan.durationHours / 24} days`;
  return `${plan.durationHours} hours`;
}
