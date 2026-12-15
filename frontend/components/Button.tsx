type ButtonProps = {
  children: React.ReactNode;
  onClick?: () => void;
  type?: "button" | "submit";
};

export default function Button({
  children,
  onClick,
  type = "button",
}: ButtonProps) {
  return (
    <button
      type={type}
      onClick={onClick}
      className="h-13 w-full rounded-2xl bg-gradient-to-r from-[#FF3B6B] to-[#8B2CFF] px-4 py-3 font-semibold text-white shadow-lg"
    >
      {children}
    </button>
  );
}