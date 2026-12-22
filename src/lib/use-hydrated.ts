"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * False while the server HTML is being matched, true straight after. Use it for
 * anything that depends on the visitor's own clock, time zone or date format:
 * the server has a different one, and React rejects the page when they disagree.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
