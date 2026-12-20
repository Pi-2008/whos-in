import { cn } from "@/lib/cn";
import type { ButtonHTMLAttributes } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger"; loading?: boolean };

export function Button({ variant = "primary", loading, className, children, disabled, ...rest }: Props) {
  const styles = {
    primary: "bg-accent hover:brightness-110 text-white",
    ghost: "bg-panel-2 hover:bg-line text-white",
    danger: "bg-danger hover:brightness-110 text-white",
  }[variant];
  return (
    <button disabled={disabled || loading}
      className={cn("rounded-xl px-4 py-2.5 font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed", styles, className)} {...rest}>
      {loading ? "Please wait…" : children}
    </button>
  );
}
