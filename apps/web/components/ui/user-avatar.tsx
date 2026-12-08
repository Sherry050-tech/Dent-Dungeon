// components/ui/user-avatar.tsx
import { cn } from "@/lib/utils";

export function initials(first: string, last: string): string {
  return `${first[0] ?? ""}${last[0] ?? ""}`.toUpperCase();
}

export function UserAvatar({
  first,
  last,
  className,
}: {
  first: string;
  last: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#CCFBF1] text-xs font-semibold text-[#0F766E]",
        className
      )}
    >
      {initials(first, last)}
    </span>
  );
}
