import { cn } from "@/lib/utils";

/** The one size of running text on the home page. */
export const TEXT_SIZE = "text-base md:text-xl lg:text-2xl";

export function Paragraph({ className, ...props }: React.ComponentProps<"p">) {
  return <p className={cn(TEXT_SIZE, className)} {...props} />;
}
