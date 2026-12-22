"use client";

import { useHydrated } from "@/lib/use-hydrated";

/** A date in the visitor's own format and time zone. */
export function LocalDate({ value }: { value: string }) {
  const hydrated = useHydrated();
  return <time dateTime={value}>{hydrated ? new Date(value).toLocaleDateString() : ""}</time>;
}
