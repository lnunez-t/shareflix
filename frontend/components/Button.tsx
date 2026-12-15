type ButtonProps = {
  children: React.ReactNode;
  onClick?: () => void;
  type?: "button" | "submit";
  variant?: "primary" | "secondary";
  disabled?: boolean;
  loading?: boolean;
};

export default function Button({
  children,
  onClick,
  type = "button",
  variant = "primary",
  disabled = false,
  loading = false,
}: ButtonProps) {
  const styles =
    variant === "primary"
      ? "bg-gradient-to-r from-[#FF3B6B] to-[#8B2CFF] shadow-lg"
      : "bg-[#1E1E28] border border-[#2E2E3A] hover:bg-[#2E2E3A]";
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      aria-busy={loading}
      className={`flex h-13 w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 font-semibold text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-60 ${styles}`}
    >
      {loading && (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden />
      )}
      {children}
    </button>
  );
}
