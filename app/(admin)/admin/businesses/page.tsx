"use client";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useMutation, useQuery } from "convex/react";
import {
  Building2,
  Check,
  MapPin,
  Percent,
  Search,
  Store,
  Wallet,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  EmptyState,
  money,
  PageHeader,
  StatCard,
  StatusPill,
  TableSkeleton,
  titleCase,
} from "../_components/admin-ui";

export default function AdminBusinessesPage() {
  const businesses = useQuery(api.admin.businesses);
  const setApproval = useMutation(api.businesses.setApproval);
  const setCommissionRate = useMutation(api.admin.setCommissionRate);

  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [rateDraft, setRateDraft] = useState("");

  const rows = useMemo(() => businesses ?? [], [businesses]);
  const loading = businesses === undefined;

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((business) =>
      [business.name, business.category, business.ownerName, business.address]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(needle))
    );
  }, [rows, search]);

  const stats = useMemo(
    () => ({
      total: rows.length,
      pending: rows.filter((b) => b.status === "pending").length,
      active: rows.filter((b) => b.status === "active").length,
      owed: rows.reduce((sum, b) => sum + b.owedAmount, 0),
    }),
    [rows]
  );

  const decide = async (
    businessId: Id<"businesses">,
    status: "active" | "suspended"
  ) => {
    try {
      await setApproval({ businessId, status });
      toast.success(status === "active" ? "Business approved" : "Business suspended");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to update business"
      );
    }
  };

  const saveRate = async (businessId: Id<"businesses">) => {
    const percent = Number(rateDraft);
    if (!Number.isFinite(percent) || percent < 0 || percent > 50) {
      toast.error("Commission must be between 0 and 50%");
      return;
    }
    try {
      await setCommissionRate({ businessId, commissionRate: percent / 100 });
      toast.success("Commission updated");
      setEditing(null);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to update commission"
      );
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Businesses"
        description="Vendors selling through the platform, their approval state and what they are owed."
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Vendors" value={stats.total} icon={Building2} loading={loading} />
        <StatCard
          label="Pending approval"
          value={stats.pending}
          icon={Store}
          tone={stats.pending > 0 ? "warning" : "default"}
          loading={loading}
        />
        <StatCard label="Active" value={stats.active} tone="positive" loading={loading} />
        <StatCard
          label="Owed to vendors"
          value={money(stats.owed)}
          icon={Wallet}
          loading={loading}
        />
      </div>

      <Card>
        <CardHeader className="flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Vendor directory</CardTitle>
            <CardDescription>
              Pending vendors are listed first so approvals never get buried.
            </CardDescription>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search vendor or owner"
              className="pl-8"
            />
          </div>
        </CardHeader>

        <CardContent>
          {loading ? (
            <TableSkeleton rows={5} cols={6} />
          ) : visible.length === 0 ? (
            <EmptyState
              icon={Building2}
              title="No businesses registered"
              description="Vendors who sign up from the storefront land here for approval."
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Business</TableHead>
                    <TableHead>Owner</TableHead>
                    <TableHead className="text-right">Products</TableHead>
                    <TableHead className="text-right">Sales</TableHead>
                    <TableHead className="text-right">Owed</TableHead>
                    <TableHead>Commission</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visible.map((business) => (
                    <TableRow key={business._id}>
                      <TableCell>
                        <p className="font-medium">{business.name}</p>
                        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <MapPin className="h-3 w-3" />
                          {business.address}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {titleCase(business.category)}
                        </p>
                      </TableCell>

                      <TableCell className="text-sm">
                        <p>{business.ownerName}</p>
                        <p className="text-xs text-muted-foreground">
                          {business.phone}
                        </p>
                      </TableCell>

                      <TableCell className="text-right tabular-nums">
                        {business.productCount}
                      </TableCell>

                      <TableCell className="text-right tabular-nums">
                        {money(business.grossSales)}
                        <span className="block text-xs text-muted-foreground">
                          {business.deliveredCount} delivered
                        </span>
                      </TableCell>

                      <TableCell className="text-right tabular-nums">
                        {money(business.owedAmount)}
                      </TableCell>

                      <TableCell>
                        {editing === business._id ? (
                          <div className="flex items-center gap-1">
                            <Input
                              value={rateDraft}
                              onChange={(event) => setRateDraft(event.target.value)}
                              className="h-8 w-16"
                              inputMode="decimal"
                            />
                            <span className="text-xs text-muted-foreground">%</span>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8"
                              onClick={() => saveRate(business._id)}
                            >
                              <Check className="h-4 w-4" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8"
                              onClick={() => setEditing(null)}
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="flex items-center gap-1 rounded px-1.5 py-0.5 text-sm tabular-nums hover:bg-muted"
                            onClick={() => {
                              setEditing(business._id);
                              setRateDraft(
                                (business.commissionRate * 100).toFixed(1)
                              );
                            }}
                          >
                            {(business.commissionRate * 100).toFixed(1)}
                            <Percent className="h-3 w-3 text-muted-foreground" />
                          </button>
                        )}
                      </TableCell>

                      <TableCell>
                        <StatusPill status={business.status} />
                      </TableCell>

                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          {business.status !== "active" ? (
                            <Button
                              size="sm"
                              onClick={() => decide(business._id, "active")}
                            >
                              <Check className="mr-1.5 h-4 w-4" />
                              Approve
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => decide(business._id, "suspended")}
                            >
                              <X className="mr-1.5 h-4 w-4" />
                              Suspend
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
