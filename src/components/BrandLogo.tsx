export const QRPRINT_WORDMARK_LOGO = '/assets/aistudio/QRPrint_Scanner_Logo_b8df36f8.png';
export const QRPRINT_BADGE_LOGO = '/assets/aistudio/QRPrint_Scanning_Logo_46e4504f.png';

export function BrandLogo({
  dark = false,
  size = 'md',
}: {
  dark?: boolean;
  size?: 'sm' | 'md' | 'lg';
}) {
  const heightClass =
    size === 'sm' ? 'h-8' : size === 'lg' ? 'h-11' : 'h-9 sm:h-10';

  if (dark) {
    return (
      <span className="inline-flex items-center rounded-xl bg-white px-2.5 py-1 shadow-sm select-none shrink-0">
        <img
          src={QRPRINT_WORDMARK_LOGO}
          alt="QRPrint"
          className={`${heightClass} w-auto object-contain`}
        />
      </span>
    );
  }

  return (
    <span className="inline-flex items-center select-none shrink-0">
      <img
        src={QRPRINT_WORDMARK_LOGO}
        alt="QRPrint — Scan. Upload. Print."
        className={`${heightClass} w-auto object-contain mix-blend-multiply`}
      />
    </span>
  );
}

export function BrandBadge({
  size = 48,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  return (
    <img
      src={QRPRINT_BADGE_LOGO}
      alt="QRPrint — Scan · Upload · Print"
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={`rounded-full object-cover bg-white shadow-sm shrink-0 ${className}`}
    />
  );
}
