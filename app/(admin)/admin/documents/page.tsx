"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useMutation, useQuery } from "convex/react";
import {
  FileSearch,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  Trash2,
  Truck,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  EmptyState,
  money,
  PageHeader,
  shortId,
  StatCard,
  StatusPill,
  TableSkeleton,
  titleCase,
} from "../_components/admin-ui";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "published", label: "Live" },
  { value: "in_delivery", label: "In delivery" },
  { value: "returned", label: "Returned" },
] as const;

export default function AdminDocumentsPage() {
  const documents = useQuery(api.admin.foundDocuments);
  const removeDocument = useMutation(api.admin.removeFoundDocument);

  const [filter, setFilter] = useState<(typeof FILTERS)[number]["value"]>("all");
  const [search, setSearch] = useState("");

  const rows = useMemo(() => documents ?? [], [documents]);
  const loading = documents === undefined;

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return rows
      .filter((doc) => (filter === "all" ? true : doc.status === filter))
      .filter((doc) => {
        if (!needle) return true;
        return [
          doc.holderNameMasked,
          doc.foundArea,
          doc.finderName,
          doc.documentType,
          doc.identifyingHint,
        ]
          .filter(Boolean)
          .some((field) => String(field).toLowerCase().includes(needle));
      });
  }, [rows, filter, search]);

  const stats = useMemo(
    () => ({
      live: rows.filter((d) => d.status === "published").length,
      inDelivery: rows.filter((d) => d.status === "in_delivery").length,
      returned: rows.filter((d) => d.status === "returned").length,
      commissions: rows
        .filter((d) => d.status === "returned")
        .reduce((sum, d) => sum + d.finderCommission, 0),
    }),
    [rows]
  );

  const remove = async (documentId: Id<"found_documents">) => {
    try {
      await removeDocument({ documentId });
      toast.success("Listing removed");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to remove listing"
      );
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Found documents"
        description="Lost-and-found listings, their claim status and the finder commissions they generate."
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Live listings"
          value={stats.live}
          icon={FileSearch}
          tone="info"
          loading={loading}
        />
        <StatCard
          label="In delivery"
          value={stats.inDelivery}
          icon={Truck}
          tone="warning"
          loading={loading}
        />
        <StatCard
          label="Returned"
          value={stats.returned}
          icon={ShieldCheck}
          tone="positive"
          loading={loading}
        />
        <StatCard
          label="Finder commissions"
          value={money(stats.commissions)}
          hint="Earned on returned documents"
          loading={loading}
        />
      </div>

      <Card>
        <CardHeader className="gap-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <CardTitle>Listings</CardTitle>
              <CardDescription>
                Holder names are masked on the storefront; you see the same
                masked value plus the finder&apos;s contact details.
              </CardDescription>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <Tabs
                value={filter}
                onValueChange={(value) =>
                  setFilter(value as (typeof FILTERS)[number]["value"])
                }
              >
                <TabsList>
                  {FILTERS.map((option) => (
                    <TabsTrigger key={option.value} value={option.value}>
                      {option.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>

              <div className="relative w-full sm:w-56">
                <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Holder, area, finder"
                  className="pl-8"
                />
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {loading ? (
            <TableSkeleton rows={5} cols={6} />
          ) : visible.length === 0 ? (
            <EmptyState
              icon={FileSearch}
              title="No listings"
              description="Documents published by finders will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Document</TableHead>
                    <TableHead>Found area</TableHead>
                    <TableHead>Finder</TableHead>
                    <TableHead>Claimed by</TableHead>
                    <TableHead className="text-right">Commission</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visible.map((doc) => (
                    <TableRow key={doc._id}>
                      <TableCell>
                        <p className="font-medium">
                          {titleCase(doc.documentType)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {doc.holderNameMasked} · {doc.identifyingHint}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(doc.createdAt).toLocaleDateString()}
                        </p>
                      </TableCell>

                      <TableCell className="text-sm">
                        <span className="flex items-center gap-1.5">
                          <MapPin className="h-3 w-3 text-muted-foreground" />
                          {doc.foundArea}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {doc.pickupAddress.city}
                        </span>
                      </TableCell>

                      <TableCell className="text-sm">
                        <p>{doc.finderName}</p>
                        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Phone className="h-3 w-3" />
                          {doc.finderPhone}
                        </p>
                      </TableCell>

                      <TableCell className="text-sm">
                        {doc.claimedByName ?? (
                          <span className="text-muted-foreground">—</span>
                        )}
                        {doc.orderId && (
                          <span className="block text-xs text-muted-foreground">
                            {shortId(doc.orderId)}
                          </span>
                        )}
                      </TableCell>

                      <TableCell className="text-right tabular-nums">
                        {money(doc.finderCommission)}
                      </TableCell>

                      <TableCell>
                        <StatusPill status={doc.status} />
                      </TableCell>

                      <TableCell className="text-right">
                        {doc.status !== "removed" &&
                          doc.status !== "in_delivery" && (
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button variant="ghost" size="sm">
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>
                                    Remove this listing?
                                  </AlertDialogTitle>
                                  <AlertDialogDescription>
                                    It disappears from the storefront
                                    immediately. Use this for spam or documents
                                    already returned off-platform.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                                  <AlertDialogAction
                                    onClick={() => remove(doc._id)}
                                  >
                                    Remove
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          )}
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
