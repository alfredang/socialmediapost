const GREEN = "text-green-700 dark:text-green-400";
const RED = "text-red-700 dark:text-red-400";
const AMBER = "text-amber-700 dark:text-amber-400";
const BLUE = "text-brand-600 dark:text-brand-400";
const GREY = "text-slate-600 dark:text-slate-300";

const STYLES: Record<string, string> = {
  published: GREEN,
  success: GREEN,
  active: GREEN,
  paid: GREEN,
  connected: GREEN,
  failed: RED,
  revoked: RED,
  needs_reauth: RED,
  partial: AMBER,
  publishing: AMBER,
  pending: AMBER,
  pending_page: AMBER,
  scheduled: BLUE,
  queued: BLUE,
  draft: GREY,
  paused: GREY,
};

const LABELS: Record<string, string> = {
  published: "Success",
  needs_reauth: "Reauth required",
  pending_page: "Choose a Page",
  partial: "Partial",
};

/** Status as coloured text with a dot, never a pill. */
export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold capitalize ${STYLES[status] ?? GREY}`}>
      <span className="h-2 w-2 rounded-full bg-current" />
      {LABELS[status] ?? status}
    </span>
  );
}
