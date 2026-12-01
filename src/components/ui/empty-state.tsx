import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-dashed border-[#CBD7D1] bg-white px-6 py-12 text-center",
        className
      )}
    >
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#E8F3EE] text-[#237A57]">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="text-base font-semibold text-[#173B32]">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-[#52635D]">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
