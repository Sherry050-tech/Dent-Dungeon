// app/(app)/settings/staff/page.tsx  (admins only)
"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MoreHorizontal, Plus, UserCog } from "lucide-react";
import { RequireCan } from "@/components/auth/require-can";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Pagination } from "@/components/ui/pagination";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { UserAvatar } from "@/components/ui/user-avatar";
import { useAuth } from "@/features/auth/auth-provider";
import { listStaff } from "@/features/users/api";
import { StaffDialog } from "@/features/users/staff-dialog";
import { StatusDialog } from "@/features/users/status-dialog";
import { queryKeys } from "@/lib/query-keys";
import type { Role, StaffFilters, User } from "@/types/api";

const LIMIT = 20;
const ALL = "all";

function StaffScreen() {
  const { user: me } = useAuth();
  const [role, setRole] = useState(ALL);
  const [status, setStatus] = useState(ALL);
  const [page, setPage] = useState(1);
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<User | undefined>();
  const [toggling, setToggling] = useState<User | null>(null);

  const filters: StaffFilters = {
    role: role === ALL ? undefined : (role as Role),
    is_active: status === ALL ? undefined : status === "active",
    page,
    limit: LIMIT,
  };
  const q = useQuery({ queryKey: queryKeys.staff(filters), queryFn: () => listStaff(filters) });

  return (
    <div>
      <PageHeader
        title="Staff"
        subtitle="Manage who can sign in to your clinic."
        actions={<Button onClick={() => setAddOpen(true)}><Plus className="mr-2 h-4 w-4" aria-hidden="true" /> Add staff</Button>}
      />

      <div className="mb-4 flex flex-wrap gap-3">
        <Select value={role} onValueChange={(v) => { setRole(v); setPage(1); }}>
          <SelectTrigger className="w-44" aria-label="Filter by role"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All roles</SelectItem>
            <SelectItem value="admin">Admin</SelectItem>
            <SelectItem value="doctor">Doctor</SelectItem>
            <SelectItem value="receptionist">Receptionist</SelectItem>
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
          <SelectTrigger className="w-44" aria-label="Filter by status"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All statuses</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="inactive">Deactivated</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {q.isPending ? (
        <div className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14 w-full" />)}</div>
      ) : q.isError ? (
        <ErrorState message={q.error.message} onRetry={() => q.refetch()} />
      ) : q.data.items.length === 0 ? (
        <EmptyState icon={UserCog} title="No staff match" description="Try different filters, or add a team member." />
      ) : (
        <div className="rounded-xl border border-border bg-card shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="hidden px-4 py-3 font-medium md:table-cell">Treats patients</th>
                  <th className="hidden px-4 py-3 font-medium sm:table-cell">Status</th>
                  <th className="px-4 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {q.data.items.map((u) => {
                  const self = u.id === me?.id;
                  return (
                    <tr key={u.id}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <UserAvatar first={u.first_name} last={u.last_name} />
                          <div className="min-w-0">
                            <p className="font-medium">
                              {u.first_name} {u.last_name}
                              {self && <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs font-normal text-muted-foreground">You</span>}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3"><StatusBadge status={u.role} /></td>
                      <td className="hidden px-4 py-3 md:table-cell">{u.is_practitioner ? "Yes" : <span className="text-muted-foreground">—</span>}</td>
                      <td className="hidden px-4 py-3 sm:table-cell"><StatusBadge status={u.is_active ? "active" : "inactive"} /></td>
                      <td className="px-4 py-3 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" aria-label={`Actions for ${u.first_name} ${u.last_name}`}>
                              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => setEditing(u)}>Edit</DropdownMenuItem>
                            {!self && (
                              <DropdownMenuItem onSelect={() => setToggling(u)} className={u.is_active ? "text-destructive" : ""}>
                                {u.is_active ? "Deactivate" : "Reactivate"}
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-4 pb-4"><Pagination page={page} limit={LIMIT} total={q.data.total} onPageChange={setPage} /></div>
        </div>
      )}

      <StaffDialog open={addOpen} onOpenChange={setAddOpen} />
      <StaffDialog open={editing !== undefined} onOpenChange={(o) => !o && setEditing(undefined)} staff={editing} />
      <StatusDialog staff={toggling} onClose={() => setToggling(null)} />
    </div>
  );
}

export default function StaffPage() {
  return (
    <RequireCan action="staff.manage" description="Only clinic admins can manage staff.">
      <StaffScreen />
    </RequireCan>
  );
}
