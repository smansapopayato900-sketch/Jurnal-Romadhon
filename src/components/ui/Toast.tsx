import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useToast } from '../../hooks/useToast';

export function ToastContainer() {
  const { toasts, dismissToast } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed top-4 right-4 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2rem)]"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const toneClass =
          t.variant === 'error'
            ? 'bg-[#FDE8EA] text-[#9F1D2E]'
            : t.variant === 'success'
              ? 'bg-[#D9F7EE] text-[#0B5D47]'
              : 'bg-[#CEF3F8] text-[#06323F]';
        const Icon =
          t.variant === 'error' ? AlertCircle : t.variant === 'success' ? CheckCircle2 : Info;

        return (
          <div
            key={t.id}
            className={`clay rounded-[22px] p-4 flex items-start gap-3 ${toneClass}`}
            role="status"
          >
            <Icon className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="flex-1 min-w-0">
              <p className="font-bold text-sm">{t.title}</p>
              {t.description && <p className="text-xs font-semibold mt-0.5">{t.description}</p>}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Tutup notifikasi"
              className="min-h-[44px] min-w-[44px] -my-2 -mr-2 rounded-full hover:bg-black/5 flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
