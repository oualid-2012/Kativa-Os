import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap transition-colors",
  {
    variants: {
      variant: {
        default: "border-transparent bg-[#173B32] text-white",
        emerald: "border-[#BFE0D0] bg-[#E8F3EE] text-[#173B32]",
        neutral: "border-[#DCE4E0] bg-[#F5F7F6] text-[#394A44]",
        warning: "border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]",
        critical: "border-[#FECACA] bg-[#FEE2E2] text-[#991B1B]",
        info: "border-[#BAE6FD] bg-[#E0F2FE] text-[#075985]",
        purple: "border-[#DDD6FE] bg-[#F3E8FF] text-[#5B21B6]",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
