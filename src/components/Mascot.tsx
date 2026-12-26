/** Posty, the courier bird: LahLah Post's own mascot, drawn in the brand blues. */
export function Mascot({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 132" className={className} role="img" aria-label="Posty, the LahLah Post courier bird">
      <ellipse className="posty-shadow" cx="60" cy="126" rx="28" ry="4" fill="#0e1a33" opacity=".14" />
      <g className="posty-body">
        <path d="M48 112v10M43 122h10M72 112v10M67 122h10" stroke="#ff9f1c" strokeWidth="4" strokeLinecap="round" fill="none" />
        <path d="M95 86c12 0 18-7 20-15-8 2-14 0-20-4Z" fill="#1748c4" />
        <path d="M60 24c-25 0-40 18-40 44s15 46 40 46 40-20 40-46-15-44-40-44Z" fill="#2f6df6" />
        <ellipse cx="60" cy="86" rx="27" ry="25" fill="#eff5ff" />
        <path d="M53 76v20l17-10Z" fill="#1d5bf0" stroke="#1d5bf0" strokeWidth="4" strokeLinejoin="round" />
        <path d="M22 40C24 20 40 10 60 10s36 10 38 30c-24-8-52-8-76 0Z" fill="#0f1c38" />
        <path d="M18 42c26-11 58-11 84 0-2 5-6 6-10 5-21-6-43-6-64 0-4 1-8 0-10-5Z" fill="#ffd23f" />
        <path d="m66 17-15 6 6 2 2 6Z" fill="#fff" />
        <g className="posty-eyes">
          <circle cx="45" cy="56" r="9" fill="#fff" /><circle cx="75" cy="56" r="9" fill="#fff" />
          <circle cx="47" cy="57" r="4.5" fill="#0e1a33" /><circle cx="73" cy="57" r="4.5" fill="#0e1a33" />
          <circle cx="48.5" cy="55.5" r="1.5" fill="#fff" /><circle cx="74.5" cy="55.5" r="1.5" fill="#fff" />
        </g>
        <path d="M52 64h16l-8 9Z" fill="#ff9f1c" stroke="#ff9f1c" strokeWidth="2" strokeLinejoin="round" />
        <circle cx="34" cy="68" r="4" fill="#ff8a8a" opacity=".6" /><circle cx="86" cy="68" r="4" fill="#ff8a8a" opacity=".6" />
        <path className="posty-wing" d="M22 70C8 68 2 56 6 44c6 8 12 10 20 12Z" fill="#1748c4" />
      </g>
    </svg>
  );
}
