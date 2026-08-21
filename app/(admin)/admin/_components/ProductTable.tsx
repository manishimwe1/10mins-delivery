"use client";

import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { api } from "@/convex/_generated/api";
import { useQuery } from "convex/react";
import { Package } from "lucide-react";
import Image from "next/image";
import { useMemo } from "react";
import { EmptyState, money, TableSkeleton, titleCase } from "./admin-ui";

/** Stock thresholds that decide the badge colour. */
const OUT_OF_STOCK = 0;
const LOW_STOCK = 10;

export function ProductTable({ search = "" }: { search?: string }) {
  const products = useQuery(api.products.getProducts);

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const all = products ?? [];
    if (!needle) return all;
    return all.filter((product) =>
      [product.name, product.category, product.description]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(needle))
    );
  }, [products, search]);

  if (products === undefined) return <TableSkeleton rows={5} cols={5} />;

  if (visible.length === 0) {
    return (
      <EmptyState
        icon={Package}
        title={search ? "No products match" : "No products yet"}
        description={
          search
            ? "Try a different search term."
            : "Add your first product to start selling."
        }
      />
    );
  }

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Product</TableHead>
            <TableHead>Category</TableHead>
            <TableHead className="text-right">Price</TableHead>
            <TableHead className="text-right">Stock</TableHead>
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {visible.map((product) => {
            const stock = product.stock_quantity;
            const tone =
              stock <= OUT_OF_STOCK
                ? "border-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-400"
                : stock <= LOW_STOCK
                  ? "border-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                  : "border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400";
            const label =
              stock <= OUT_OF_STOCK
                ? "Out of stock"
                : stock <= LOW_STOCK
                  ? "Low stock"
                  : "In stock";

            return (
              <TableRow key={product._id}>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-md border bg-muted">
                      {product.image_url?.[0] ? (
                        <Image
                          src={product.image_url[0]}
                          alt={product.name}
                          fill
                          sizes="40px"
                          className="object-cover"
                        />
                      ) : (
                        <Package className="absolute inset-0 m-auto h-4 w-4 text-muted-foreground" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-medium">{product.name}</p>
                      <p className="max-w-[320px] truncate text-xs text-muted-foreground">
                        {product.description}
                      </p>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="text-sm">
                  {titleCase(product.category)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {money(product.price)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {stock}
                  {product.unit ? ` ${product.unit}` : ""}
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className={tone}>
                    {label}
                  </Badge>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

export default ProductTable;
