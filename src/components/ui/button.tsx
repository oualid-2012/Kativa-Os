import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#237A57] focus-visible:ring-offset-2 cursor-pointer",
  {
    variants: {
      variant: {
        default: "bg-[#173B32] text-white hover:bg-[#1E4C40] shadow-xs",
        emerald: "bg-[#237A57] text-white hover:bg-[#1D6749] shadow-xs",
        outline:
          "border border-[#DCE4E0] bg-white text-[#18201E] hover:bg-[#F5F7F6] hover:border-[#C7D4CE]",
        secondary: "bg-[#E8F3EE] text-[#173B32] hover:bg-[#D8ECE3]",
        ghost: "text-[#394A44] hover:bg-[#EEF2F0] hover:text-[#173B32]",
        destructive: "bg-[#B91C1C] text-white hover:bg-[#991B1B] shadow-xs",
        warning: "bg-[#D97706] text-white hover:bg-[#B45309] shadow-xs",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-8.5 rounded-md px-3 text-xs",
        lg: "h-11 rounded-lg px-6",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";
