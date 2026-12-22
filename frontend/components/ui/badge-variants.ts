import { cva } from "class-variance-authority"

export const badgeVariants = cva(
  "inline-flex items-center border-2 border-border px-2.5 py-0.5 font-mono text-xs font-bold shadow-hard-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground",
        secondary: "bg-secondary text-secondary-foreground",
        success: "bg-success text-success-foreground",
        warning: "bg-accent text-accent-foreground",
        destructive: "bg-destructive text-destructive-foreground",
        outline: "bg-background text-foreground",
        flat: "border bg-background px-2 text-[10px] uppercase tracking-wide text-muted-foreground shadow-none",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)
