"use client";

import { useEffect, useState } from "react";
import { PRIVACY_LABELS, PublishOptions } from "@/lib/publish-options";

export interface TikTokCreator {
  nickname: string;
  username: string | null;
  privacyOptions: string[];
  commentDisabled: boolean;
  duetDisabled: boolean;
  stitchDisabled: boolean;
  maxSeconds: number | null;
}

export interface TikTokState {
  options: PublishOptions;
  disclose: boolean;
  creator: TikTokCreator | null;
}

export const EMPTY_TIKTOK: TikTokState = {
  options: { allowComment: false, allowDuet: false, allowStitch: false, brandOrganic: false, brandContent: false },
  disclose: false,
  creator: null,
};

/** Why this can't be posted to TikTok yet, or null when it can. */
export function tiktokProblem(s: TikTokState): string | null {
  if (!s.creator) return "Waiting for your TikTok account details";
  if (!s.options.privacy) return "Choose who can watch this on TikTok";
  if (s.disclose && !s.options.brandOrganic && !s.options.brandContent) {
    return "Say whether the TikTok video promotes you, a third party, or both";
  }
  return null;
}

// TikTok's Content Posting guidelines require all of this: the account name, an
// audience with no preselected value, interactions off until chosen, commercial
// disclosure, and consent wording. App review checks for each one.
export function TikTokSettings({
  profileId,
  value,
  onChange,
}: {
  profileId: string;
  value: TikTokState;
  onChange: (update: (s: TikTokState) => TikTokState) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const { options, creator, disclose } = value;

  useEffect(() => {
    let stale = false;
    fetch(`/api/internal/tiktok/creator?profileId=${encodeURIComponent(profileId)}`)
      .then((r) => r.json())
      .then((d) => {
        if (stale) return;
        if (d.success) {
          setError(null);
          onChange((s) => ({ ...s, creator: d.creator }));
        } else setError(d.error);
      })
      .catch(() => !stale && setError("Couldn't reach TikTok. Check your connection and reload."));
    return () => {
      stale = true;
    };
  }, [profileId, onChange]);

  const set = (patch: Partial<PublishOptions>) => onChange((s) => ({ ...s, options: { ...s.options, ...patch } }));

  if (error) {
    return (
      <p role="alert" className="text-sm text-red-700 dark:text-red-400">
        {error}
      </p>
    );
  }
  if (!creator) return <p className="text-sm text-slate-500 dark:text-slate-400">Getting your TikTok account details…</p>;

  const interactions = [
    { key: "allowComment", label: "Comment", off: creator.commentDisabled },
    { key: "allowDuet", label: "Duet", off: creator.duetDisabled },
    { key: "allowStitch", label: "Stitch", off: creator.stitchDisabled },
  ] as const;

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600 dark:text-slate-300">
        Posting as <strong className="text-slate-900 dark:text-white">{creator.nickname}</strong>
        {creator.username ? ` (@${creator.username})` : ""}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="tt-privacy">Who can watch</label>
          <select
            id="tt-privacy"
            className="input cursor-pointer"
            value={options.privacy ?? ""}
            onChange={(e) => set({ privacy: e.target.value || undefined })}
          >
            <option value="">Choose…</option>
            {creator.privacyOptions.map((p) => (
              <option key={p} value={p} disabled={p === "SELF_ONLY" && options.brandContent}>
                {PRIVACY_LABELS[p] ?? p}
              </option>
            ))}
          </select>
          {options.brandContent && (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Branded content can&apos;t be set to Only me.</p>
          )}
        </div>
        <fieldset>
          <legend className="label">Let people</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2 pt-2">
            {interactions.map((i) => (
              <label key={i.key} className={`flex items-center gap-2 text-sm ${i.off ? "opacity-50" : "cursor-pointer"}`}>
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-emerald-600"
                  disabled={i.off}
                  checked={!i.off && Boolean(options[i.key])}
                  onChange={(e) => set({ [i.key]: e.target.checked })}
                />
                {i.label}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <div>
        <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            className="h-4 w-4 accent-emerald-600"
            checked={disclose}
            onChange={(e) => {
              const on = e.target.checked;
              onChange((s) => ({
                ...s,
                disclose: on,
                options: on ? s.options : { ...s.options, brandOrganic: false, brandContent: false },
              }));
            }}
          />
          This video promotes a brand, product or service
        </label>
        {disclose && (
          <div className="anim-reveal mt-3 space-y-2 pl-6 text-sm">
            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-emerald-600"
                checked={Boolean(options.brandOrganic)}
                onChange={(e) => set({ brandOrganic: e.target.checked })}
              />
              <span><strong>Your brand.</strong> You are promoting yourself or your own business.</span>
            </label>
            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-emerald-600"
                checked={Boolean(options.brandContent)}
                onChange={(e) =>
                  set({
                    brandContent: e.target.checked,
                    ...(e.target.checked && options.privacy === "SELF_ONLY" ? { privacy: undefined } : {}),
                  })
                }
              />
              <span><strong>Branded content.</strong> You are promoting another brand or a third party.</span>
            </label>
            {(options.brandOrganic || options.brandContent) && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                TikTok will label your video &ldquo;{options.brandContent ? "Paid partnership" : "Promotional content"}&rdquo;.
              </p>
            )}
          </div>
        )}
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        By posting, you agree to TikTok&apos;s{" "}
        {options.brandContent && (
          <>
            <a className="underline" href="https://www.tiktok.com/legal/page/global/bc-policy/en" target="_blank" rel="noopener">Branded Content Policy</a> and{" "}
          </>
        )}
        <a className="underline" href="https://www.tiktok.com/legal/page/global/music-usage-confirmation/en" target="_blank" rel="noopener">Music Usage Confirmation</a>.
        It can take a few minutes for the video to appear on your profile.
      </p>
    </div>
  );
}
