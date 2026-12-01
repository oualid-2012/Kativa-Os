import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export const SelectField = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => (
  <div className="relative w-full">
    <select
      ref={ref}
      className={cn(
        "flex h-10 w-full appearance-none rounded-lg border border-[#DCE4E0] bg-white pl-3 pr-9 py-2 text-sm text-[#18201E] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#237A57] focus-visible:border-[#237A57] disabled:cursor-not-allowed disabled:bg-[#F5F7F6] disabled:opacity-60",
        className
      )}
      {...props}
    >
      {children}
    </select>
    <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#52635D]" />
  </div>
));
SelectField.displayName = "SelectField";
