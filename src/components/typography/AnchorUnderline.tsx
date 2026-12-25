import { SelectableLink } from "@/components/common/DirectionalSelection";
import { cn } from "@/lib/utils";

/** Must be inside a `SelectionGroup`. */
export function AnchorUnderline({ className, ...props }: React.ComponentProps<"a">) {
  return <SelectableLink className={cn("anchor-underline", className)} {...props} />;
}
