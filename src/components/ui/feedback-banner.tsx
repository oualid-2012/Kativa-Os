import { AlertCircle, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

export function FeedbackBanner({
  status,
  message,
  className,
}: {
  status: "success" | "error";
  message: string;
  className?: string;
}) {
  const isSuccess = status === "success";
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm",
        isSuccess
          ? "border-[#BFE0D0] bg-[#E8F3EE] text-[#173B32]"
          : "border-[#FECACA] bg-[#FEE2E2] text-[#991B1B]",
        className
      )}
    >
      {isSuccess ? (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#237A57]" />
      ) : (
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]" />
      )}
      <span className="font-medium">{message}</span>
    </div>
  );
}
