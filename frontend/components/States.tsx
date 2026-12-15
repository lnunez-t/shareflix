import type { ApiError } from "@/lib/api";

export function Spinner({ className = "py-10" }: { className?: string }) {
  return (
    <div className={`flex justify-center ${className}`} role="status" aria-label="Chargement">
      <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#2A2A36] border-t-[#FF3B6B]" />
    </div>
  );
}

export function EmptyState({ icon, title, text, action }: { icon?: React.ReactNode; title: string; text?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[#2A2A36] px-6 py-10 text-center">
      {icon && <span className="text-[#8B2CFF]">{icon}</span>}
      <p className="font-semibold text-white">{title}</p>
      {text && <p className="text-sm text-[#A1A1AA]">{text}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: ApiError; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border border-[#FF3B6B]/30 bg-[#FF3B6B]/5 px-6 py-8 text-center">
      <p className="text-sm text-[#FF8FA8]">{error.message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="text-sm font-semibold text-[#FF3B6B] hover:underline">
          Réessayer
        </button>
      )}
    </div>
  );
}

export function SectionHeader({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <h2 className="text-lg font-semibold text-white">{title}</h2>
      {action}
    </div>
  );
}
