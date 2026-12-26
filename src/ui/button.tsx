import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
const variants = cva("btn", {
  variants: {
    variant: {
      primary: "primary",
      outline: "outline-btn",
      ghost: "ghost",
      danger: "danger",
    },
    size: { normal: "", icon: "icon", lg: "large" },
  },
  defaultVariants: { variant: "primary", size: "normal" },
});
export function Button({
  asChild,
  variant,
  size,
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> &
  VariantProps<typeof variants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      type={asChild ? undefined : type}
      className={cn(variants({ variant, size }), className)}
      {...props}
    />
  );
}
