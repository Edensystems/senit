"use client";

import { useRegional } from "@/lib/geo/regional-context";

export default function RegionalFooterDetails() {
  const { country, currency, timezone } = useRegional();

  return (
    <li>
      {country} · {currency} · Timezone: {timezone}
    </li>
  );
}
