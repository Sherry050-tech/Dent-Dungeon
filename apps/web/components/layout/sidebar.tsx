// components/layout/sidebar.tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/layout/logo";
import { CLINIC_NAV, MAIN_NAV, isActive, type NavItem } from "@/components/layout/nav-config";
import { StatusBadge } from "@/components/ui/status-badge";
import { UserAvatar } from "@/components/ui/user-avatar";
import { useAuth } from "@/features/auth/auth-provider";
import { cn } from "@/lib/utils";

function NavGroup({
  label,
  items,
  onNavigate,
}: {
  label: string;
  items: NavItem[];
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const { user } = useAuth();
  const shown = items.filter((i) => !i.visible || (user && i.visible(user)));
  if (shown.length === 0) return null;

  return (
    <div>
      <p className="px-3 pb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <ul className="space-y-0.5">
        {shown.map((item) => {
          const active = isActive(item, pathname);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "bg-[#CCFBF1]/60 text-[#0F766E]"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {active && (
                  <span aria-hidden="true" className="absolute inset-y-1.5 left-0 w-[3px] rounded-r bg-[#0F766E]" />
                )}
                <item.icon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// Used in the fixed desktop sidebar and inside the mobile drawer.
export function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useAuth();
  return (
    <div className="flex h-full flex-col bg-card">
      <div className="flex h-16 items-center px-5">
        <Logo />
      </div>
      <nav aria-label="Main" className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
        <NavGroup label="Main" items={MAIN_NAV} onNavigate={onNavigate} />
        <NavGroup label="Clinic" items={CLINIC_NAV} onNavigate={onNavigate} />
      </nav>
      {user && (
        <div className="flex items-center gap-3 border-t border-border p-4">
          <UserAvatar first={user.first_name} last={user.last_name} />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">
              {user.first_name} {user.last_name}
            </p>
            <StatusBadge status={user.role} className="mt-0.5" />
          </div>
        </div>
      )}
    </div>
  );
}

export function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 border-r border-border lg:block">
      <SidebarContent />
    </aside>
  );
}
