import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { canInstall, installApp } = usePWAInstall();
  if (!canInstall) return null;

  return (
    <button
      type="button"
      onClick={installApp}
      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      title="Install QRPrint App"
    >
      <Download className="h-3.5 w-3.5" />
      <span>{compact ? 'Install' : 'Install App'}</span>
    </button>
  );
}
