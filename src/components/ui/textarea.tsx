import * as React from "react";
import { cn } from "@/lib/utils";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    className={cn(
      "flex min-h-[84px] w-full rounded-lg border border-[#DCE4E0] bg-white px-3 py-2 text-sm text-[#18201E] placeholder:text-[#7A8B85] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#237A57] focus-visible:border-[#237A57] disabled:cursor-not-allowed disabled:opacity-60",
      className
    )}
    ref={ref}
    {...props}
  />
));
Textarea.displayName = "Textarea";
