import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const variants = cva(
  "press inline-flex items-center justify-center gap-2 rounded-sm font-medium transition-[opacity,background-color,color] duration-150 ease-out disabled:pointer-events-none disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine",
  {
    variants: {
      variant: {
        primary: "bg-pine text-pine-fg hover:opacity-90",
        secondary: "border border-line-strong bg-elevated text-ink hover:bg-bg",
        ghost: "bg-transparent text-muted hover:text-ink",
        danger: "bg-danger-soft text-danger",
        ink: "bg-ink text-bg hover:opacity-90",
      },
      size: {
        md: "min-h-11 px-4 text-sm",
        sm: "min-h-11 px-3 text-sm",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export function Button({
  className,
  variant,
  size,
  asChild,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof variants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return <Comp className={cn(variants({ variant, size }), className)} {...props} />;
}
