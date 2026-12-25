import { cn } from "@/lib/utils";

/** Highlights plain text with the background of a link, but no underline: that's what marks a link. */
export function InlineBadge({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn("rounded-[2px] bg-primary/20 box-decoration-clone px-0.5 text-foreground", className)}
      {...props}
    />
  );
}
