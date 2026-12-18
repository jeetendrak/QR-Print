export function BrandLogo({ dark = false }: { dark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width="32"
        height="32"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        aria-hidden="true"
      >
        <rect width="36" height="36" rx="9" fill="#059669" />
        <rect x="7" y="7" width="9" height="9" rx="2" stroke="white" strokeWidth="2.2" />
        <rect x="10.2" y="10.2" width="2.6" height="2.6" fill="white" />
        <rect x="20" y="7" width="9" height="9" rx="2" stroke="white" strokeWidth="2.2" />
        <rect x="23.2" y="10.2" width="2.6" height="2.6" fill="white" />
        <rect x="7" y="20" width="9" height="9" rx="2" stroke="white" strokeWidth="2.2" />
        <rect x="10.2" y="23.2" width="2.6" height="2.6" fill="white" />
        <path d="M20 21H29V26C29 27.6569 27.6569 29 26 29H20V21Z" fill="#D1FAE5" />
        <rect x="22" y="23.5" width="5" height="2" rx="1" fill="#064E3B" />
      </svg>
      <span className="flex flex-col leading-none">
        <span className={`text-lg font-extrabold tracking-tight ${dark ? 'text-white' : 'text-slate-900'}`}>
          QR<span className="text-emerald-600">Print</span>
        </span>
        <span className={`text-[10px] font-medium tracking-wider uppercase ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
          Scan · Upload · Print
        </span>
      </span>
    </span>
  );
}
