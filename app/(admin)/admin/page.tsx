"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import {
  Clock,
  DollarSign,
  Eye,
  Plus,
  ShoppingCart,
  TrendingUp,
  Upload,
  UserCheck,
  Users,
  X
} from "lucide-react";
import Image from "next/image";
import { useDropzone } from "react-dropzone";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import * as z from "zod";
import ProductTable from "./_components/ProductTable";

type AdminOrder = FunctionReturnType<typeof api.orders.getAdminOrders>[number];
type DeliveryPartner = FunctionReturnType<
  typeof api.users.getDeliveryPartners
>[number];

const PAYMENT_LABELS: Record<string, string> = {
  cash: "Cash on Delivery",
  mobile_money: "Mobile Money",
};

// Statuses that mean the order is still moving through the pipeline.
const OPEN_STATUSES = [
  "pending",
  "confirmed",
  "preparing",
  "ready_for_pickup",
  "picked_up",
  "out_for_delivery",
];

const money = (amount: number) => `${Math.round(amount).toLocaleString()} Rwf`;

const shortId = (id: string) => `ORD-${id.slice(-6).toUpperCase()}`;

const formatAddress = (a: AdminOrder["deliveryAddress"]) =>
  [a.street, a.city, a.zipCode].filter(Boolean).join(", ");

export default function AdminPanel() {
  const [selectedOrder, setSelectedOrder] = useState<AdminOrder | null>(null);
  const [isAddProductOpen, setIsAddProductOpen] = useState(false);
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);

  const addProduct = useMutation(api.products.createProduct);
  const products = useQuery(api.products.getProducts);

  // Live data — replaces the old mock arrays.
  const ordersData = useQuery(api.orders.getAdminOrders);
  const ridersData = useQuery(api.users.getDeliveryPartners);
  const assignRiderMutation = useMutation(api.orders.assignRider);
  const setUserActive = useMutation(api.users.setUserActive);

  const orders = useMemo(() => ordersData ?? [], [ordersData]);
  const riders = useMemo(() => ridersData ?? [], [ridersData]);
  const isLoadingOrders = ordersData === undefined;
  const isLoadingRiders = ridersData === undefined;

  const formSchema = z.object({
    name: z.string().min(1, "Product name is required"),
    description: z.string().min(1, "Product description is required"),
    category: z.string().min(1, "Category is required"),
    price: z.coerce.number().min(0.01, "Price must be greater than 0"),
    stock_quantity: z.coerce
      .number()
      .min(0, "Stock quantity cannot be negative"),
    images: z.array(z.string()).min(1, "At least one image is required"),
  });

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      description: "",
      category: "",
      price: 0,
      stock_quantity: 0,
      images: [],
    },
  });

  const onDrop = useCallback(
    (acceptedFiles: File[]) => {
      const newFiles = acceptedFiles.map((file) =>
        Object.assign(file, {
          preview: URL.createObjectURL(file),
        })
      );
      setUploadedFiles((prev) => [...prev, ...newFiles]);
      setImagePreviews((prev) => [
        ...prev,
        ...newFiles.map((file) => file.preview),
      ]);
      form.setValue(
        "images",
        [...form.getValues("images"), ...newFiles.map((file) => file.preview)],
        { shouldValidate: true }
      );
    },
    [form]
  );

  const removeImage = (index: number) => {
    const newUploadedFiles = uploadedFiles.filter((_, i) => i !== index);
    const newImagePreviews = imagePreviews.filter((_, i) => i !== index);
    setUploadedFiles(newUploadedFiles);
    setImagePreviews(newImagePreviews);
    form.setValue("images", newImagePreviews, { shouldValidate: true });
  };

  const onSubmit = async (values: z.infer<typeof formSchema>) => {
    try {
      if (uploadedFiles.length === 0) {
        toast.error("Please upload at least one image.");
        return;
      }

      toast.loading("Uploading images...");

      const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
      if (!cloudName) {
        throw new Error("Cloudinary cloud name is not defined.");
      }

      // 1. Upload all images to Cloudinary
      const uploadedUrls: string[] = [];
      for (const file of uploadedFiles) {
        const formData = new FormData();
        formData.append("file", file);
        formData.append(
          "upload_preset",
          process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET!
        );

        const cloudinaryUrl = `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`;

        const res = await fetch(cloudinaryUrl, {
          method: "POST",
          body: formData,
        });

        if (!res.ok) {
          const errorData = await res.json();
          throw new Error(
            `Failed to upload image ${file.name}: ${errorData.error.message}`
          );
        }

        const data = await res.json();
        uploadedUrls.push(data.secure_url);
      }
      await addProduct({
        category: values.category,
        description: values.description,
        image_url: uploadedUrls,
        name: values.name,
        price: values.price,
        stock_quantity: values.stock_quantity,
      });


      toast.success("Product added successfully!", { richColors: true });
      setIsAddProductOpen(false);
      form.reset();
      setUploadedFiles([]);
      setImagePreviews([]);
    } catch (error) {
      toast.dismiss();
      toast.error("Failed to add product.");
      console.error("Error adding product:", error);
    }
  };

  useEffect(() => {
    // Revoke the data uris to avoid memory leaks
    return () =>
      imagePreviews.forEach((preview) => URL.revokeObjectURL(preview));
  }, [imagePreviews]);

  // Stats derived from live order/rider data.
  const stats = useMemo(() => {
    const delivered = orders.filter((o) => o.status === "delivered");
    return {
      totalOrders: orders.length,
      pendingOrders: orders.filter((o) => o.status === "pending").length,
      // Revenue counts completed deliveries only — pending carts aren't money yet.
      totalRevenue: delivered.reduce((sum, o) => sum + o.totalAmount, 0),
      deliveredOrders: delivered.length,
      activeRiders: riders.filter((r) => r.isActive).length,
    };
  }, [orders, riders]);

  const getStatusBadge = (status: string) => {
    const variants: Record<string, string> = {
      pending: "bg-yellow-500/10 text-yellow-500 border-yellow-500/20",
      confirmed: "bg-sky-500/10 text-sky-500 border-sky-500/20",
      preparing: "bg-sky-500/10 text-sky-500 border-sky-500/20",
      ready_for_pickup: "bg-blue-500/10 text-blue-500 border-blue-500/20",
      picked_up: "bg-blue-500/10 text-blue-500 border-blue-500/20",
      out_for_delivery: "bg-indigo-500/10 text-indigo-500 border-indigo-500/20",
      delivered: "bg-green-500/10 text-green-500 border-green-500/20",
      cancelled: "bg-red-500/10 text-red-500 border-red-500/20",
    };
    return variants[status] ?? variants.pending;
  };

  const todaysOrders = useMemo(() => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    return orders.filter((o) => o._creationTime >= startOfDay.getTime()).length;
  }, [orders]);

  // Units sold per product, counted from delivered orders.
  const popularProducts = useMemo(() => {
    const tally = new Map<string, number>();
    for (const order of orders) {
      if (order.status !== "delivered") continue;
      for (const item of order.items) {
        tally.set(item.name, (tally.get(item.name) ?? 0) + item.quantity);
      }
    }
    return [...tally.entries()]
      .map(([name, quantity]) => ({ name, quantity }))
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 3);
  }, [orders]);

  const handleAssignRider = async (
    orderId: Id<"orders">,
    riderId: Id<"users">
  ) => {
    try {
      await assignRiderMutation({ orderId, deliveryPartnerId: riderId });
      toast.success("Rider assigned");
    } catch (error) {
      console.error("Failed to assign rider:", error);
      toast.error(
        error instanceof Error ? error.message : "Failed to assign rider"
      );
    }
  };

  const toggleRiderAvailability = async (
    riderId: Id<"users">,
    isActive: boolean
  ) => {
    try {
      await setUserActive({ userId: riderId, isActive });
      toast.success(isActive ? "Rider set available" : "Rider set offline");
    } catch (error) {
      console.error("Failed to update rider:", error);
      toast.error("Failed to update rider");
    }
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      "image/*": [".jpeg", ".png", ".jpg", ".gif", ".webp"],
    },
    multiple: true,
    maxSize: 5 * 1024 * 1024, // 5MB
  });

  return (
    <div className="min-h-screen">


      <div className="container mx-auto px-4 py-8">
        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <Card className="border-border/40 bg-card/50 backdrop-blur-sm">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Total Orders</p>
                  <p className="text-2xl font-bold">{stats.totalOrders}</p>
                </div>
                <ShoppingCart className="h-8 w-8 text-primary" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-border/40 bg-card/50 backdrop-blur-sm">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">
                    Pending Orders
                  </p>
                  <p className="text-2xl font-bold">{stats.pendingOrders}</p>
                </div>
                <Clock className="h-8 w-8 text-yellow-500" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-border/40 bg-card/50 backdrop-blur-sm">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Total Revenue</p>
                  <p className="text-2xl font-bold">
                    {money(stats.totalRevenue)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    from {stats.deliveredOrders} delivered
                  </p>
                </div>
                <DollarSign className="h-8 w-8 text-green-500" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-border/40 bg-card/50 backdrop-blur-sm">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Active Riders</p>
                  <p className="text-2xl font-bold">{stats.activeRiders}</p>
                </div>
                <Users className="h-8 w-8 text-blue-500" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Main Content Tabs */}
        <Tabs defaultValue="orders" className="space-y-6">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="orders">Orders</TabsTrigger>
            <TabsTrigger value="products">Products</TabsTrigger>
            <TabsTrigger value="riders">Riders</TabsTrigger>
            <TabsTrigger value="analytics">Analytics</TabsTrigger>
          </TabsList>

          {/* Orders Tab */}
          <TabsContent value="orders">
            <Card className="border-border/40 bg-card/50 backdrop-blur-sm">
              <CardHeader>
                <CardTitle>Order Management</CardTitle>
                <CardDescription>
                  View and manage all customer orders
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Order ID</TableHead>
                      <TableHead>Customer</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Rider</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {isLoadingOrders && (
                      <TableRow>
                        <TableCell
                          colSpan={6}
                          className="text-center text-muted-foreground py-8"
                        >
                          Loading orders…
                        </TableCell>
                      </TableRow>
                    )}
                    {!isLoadingOrders && orders.length === 0 && (
                      <TableRow>
                        <TableCell
                          colSpan={6}
                          className="text-center text-muted-foreground py-8"
                        >
                          No orders yet.
                        </TableCell>
                      </TableRow>
                    )}
                    {orders.map((order) => (
                      <TableRow key={order._id}>
                        <TableCell className="font-medium">
                          {shortId(order._id)}
                        </TableCell>
                        <TableCell>
                          <div>
                            <div className="font-medium">
                              {order.customerName}
                            </div>
                            <div className="text-sm text-muted-foreground">
                              {order.customerPhone}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>{money(order.totalAmount)}</TableCell>
                        <TableCell>
                          <Badge className={getStatusBadge(order.status)}>
                            {order.status.replaceAll("_", " ")}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {order.riderName ? (
                            <span className="text-sm">{order.riderName}</span>
                          ) : OPEN_STATUSES.includes(order.status) ? (
                            <Select
                              onValueChange={(value) =>
                                handleAssignRider(
                                  order._id,
                                  value as Id<"users">
                                )
                              }
                            >
                              <SelectTrigger className="w-32">
                                <SelectValue placeholder="Assign" />
                              </SelectTrigger>
                              <SelectContent>
                                {riders.filter((r) => r.isActive).length ===
                                0 ? (
                                  <div className="px-2 py-1.5 text-sm text-muted-foreground">
                                    No available riders
                                  </div>
                                ) : (
                                  riders
                                    .filter((r) => r.isActive)
                                    .map((rider) => (
                                      <SelectItem
                                        key={rider._id}
                                        value={rider._id}
                                      >
                                        {rider.name} ({rider.activeDeliveries}{" "}
                                        active)
                                      </SelectItem>
                                    ))
                                )}
                              </SelectContent>
                            </Select>
                          ) : (
                            <span className="text-sm text-muted-foreground">
                              —
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Dialog>
                            <DialogTrigger asChild>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setSelectedOrder(order)}
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                            </DialogTrigger>
                            <DialogContent className="max-w-2xl">
                              <DialogHeader>
                                <DialogTitle>
                                  Order Details -{" "}
                                  {selectedOrder
                                    ? shortId(selectedOrder._id)
                                    : ""}
                                </DialogTitle>
                                <DialogDescription>
                                  Complete order information
                                </DialogDescription>
                              </DialogHeader>
                              {selectedOrder && (
                                <div className="space-y-4">
                                  <div className="grid grid-cols-2 gap-4">
                                    <div>
                                      <Label>Customer</Label>
                                      <p className="text-sm">
                                        {selectedOrder.customerName}
                                      </p>
                                      <p className="text-sm text-muted-foreground">
                                        {selectedOrder.customerPhone}
                                      </p>
                                    </div>
                                    <div>
                                      <Label>Payment</Label>
                                      <p className="text-sm">
                                        {PAYMENT_LABELS[
                                          selectedOrder.paymentMethod ?? "cash"
                                        ] ?? "Cash on Delivery"}
                                      </p>
                                      <p className="text-sm text-muted-foreground capitalize">
                                        {selectedOrder.paymentStatus ??
                                          "pending"}
                                      </p>
                                    </div>
                                  </div>
                                  <div className="grid grid-cols-2 gap-4">
                                    <div>
                                      <Label>Placed</Label>
                                      <p className="text-sm">
                                        {new Date(
                                          selectedOrder._creationTime
                                        ).toLocaleString()}
                                      </p>
                                    </div>
                                    <div>
                                      <Label>Rider</Label>
                                      <p className="text-sm">
                                        {selectedOrder.riderName ??
                                          "Unassigned"}
                                      </p>
                                    </div>
                                  </div>
                                  <div>
                                    <Label>Delivery Address</Label>
                                    <p className="text-sm text-pretty">
                                      {formatAddress(
                                        selectedOrder.deliveryAddress
                                      )}
                                    </p>
                                  </div>
                                  {selectedOrder.notes && (
                                    <div>
                                      <Label>Notes</Label>
                                      <p className="text-sm text-pretty text-muted-foreground">
                                        {selectedOrder.notes}
                                      </p>
                                    </div>
                                  )}
                                  <div>
                                    <Label>Items</Label>
                                    <div className="space-y-2">
                                      {selectedOrder.items.map(
                                        (item, index) => (
                                          <div
                                            key={index}
                                            className="flex justify-between text-sm"
                                          >
                                            <span>
                                              {item.quantity}x {item.name}
                                            </span>
                                            <span>
                                              {money(
                                                item.price * item.quantity
                                              )}
                                            </span>
                                          </div>
                                        )
                                      )}
                                      <div className="border-t pt-2 font-medium">
                                        Total:{" "}
                                        {money(selectedOrder.totalAmount)}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </DialogContent>
                          </Dialog>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Products Tab */}
          <TabsContent value="products">
            <Card>
              <CardHeader className="flex justify-between items-center">
                <div>
                  <CardTitle>Product Management</CardTitle>
                  <CardDescription>Manage your product catalog</CardDescription>
                </div>

                <Dialog
                  open={isAddProductOpen}
                  onOpenChange={setIsAddProductOpen}
                >
                  <DialogTrigger asChild>
                    <Button>
                      <Plus className="h-4 w-4 mr-2" /> Add Product
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="w-full h-[90vh] overflow-hidden">
                    <ScrollArea className="w-full p-4 h-[90vh]">
                      <DialogHeader>
                        <DialogTitle>Add Product</DialogTitle>
                        <DialogDescription>
                          Fill details below to add a new product to your
                          inventory.
                        </DialogDescription>
                      </DialogHeader>

                      {/* FORM */}
                      <Form {...form}>
                        <form
                          onSubmit={form.handleSubmit(onSubmit)}
                          className="space-y-6"
                        >
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <FormField
                              control={form.control}
                              name="name"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Product Name</FormLabel>
                                  <FormControl>
                                    <Input
                                      placeholder="e.g., Fresh Bananas"
                                      {...field}
                                    />
                                  </FormControl>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            <FormField
                              control={form.control}
                              name="category"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Category</FormLabel>
                                  <Select
                                    onValueChange={field.onChange}
                                    value={field.value}
                                  >
                                    <FormControl>
                                      <SelectTrigger>
                                        <SelectValue placeholder="Select a category" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="fruits">
                                        Fruits
                                      </SelectItem>
                                      <SelectItem value="vegetables">
                                        Vegetables
                                      </SelectItem>
                                      <SelectItem value="dairy">
                                        Dairy
                                      </SelectItem>
                                      <SelectItem value="meat">Meat</SelectItem>
                                      <SelectItem value="bakery">
                                        Bakery
                                      </SelectItem>
                                      <SelectItem value="beverages">
                                        Beverages
                                      </SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                          </div>

                          <FormField
                            control={form.control}
                            name="description"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Product Description</FormLabel>
                                <FormControl>
                                  <Textarea
                                    placeholder="Provide a detailed description of the product"
                                    rows={4}
                                    {...field}
                                  />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />

                          {/* IMAGE UPLOAD */}
                          <FormField
                            control={form.control}
                            name="images"
                            render={() => (
                              <FormItem>
                                <FormLabel>Product Images</FormLabel>
                                <div
                                  {...getRootProps()}
                                  className={`border-2 border-dashed p-6 text-center cursor-pointer rounded-lg transition-colors ${
                                    isDragActive
                                      ? "border-blue-500 bg-blue-50"
                                      : "border-gray-300 hover:border-gray-400"
                                  }`}
                                >
                                  <input {...getInputProps()} />
                                  <Upload className="mx-auto h-12 w-12 text-gray-400 mb-4" />
                                  <p className="text-sm text-gray-500">
                                    Drag and drop product images here, or click
                                    to select files (Max 5MB per image)
                                  </p>
                                </div>
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4">
                                  {imagePreviews.map((preview, index) => (
                                    <div key={index} className="relative group">
                                      <div className="relative w-full h-32 rounded-lg overflow-hidden border">
                                        <Image
                                          src={preview}
                                          alt={`Product preview ${index + 1}`}
                                          fill
                                          className="object-cover"
                                        />
                                      </div>
                                      <Button
                                        type="button"
                                        size="icon"
                                        variant="destructive"
                                        className="absolute -top-2 -right-2 h-6 w-6"
                                        onClick={() => removeImage(index)}
                                      >
                                        <X className="h-3 w-3" />
                                      </Button>
                                    </div>
                                  ))}
                                </div>
                                <FormMessage />
                              </FormItem>
                            )}
                          />

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <FormField
                              control={form.control}
                              name="price"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Price ($)</FormLabel>
                                  <FormControl>
                                    <Input
                                      type="number"
                                      step="0.01"
                                      placeholder="e.g., 9.99"
                                      {...field}
                                      onChange={(e) =>
                                        field.onChange(
                                          parseFloat(e.target.value)
                                        )
                                      }
                                    />
                                  </FormControl>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            <FormField
                              control={form.control}
                              name="stock_quantity"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Stock Quantity</FormLabel>
                                  <FormControl>
                                    <Input
                                      type="number"
                                      placeholder="e.g., 100"
                                      {...field}
                                      onChange={(e) =>
                                        field.onChange(
                                          parseInt(e.target.value, 10)
                                        )
                                      }
                                    />
                                  </FormControl>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                          </div>

                          <div className="flex justify-end gap-2 pt-4 pb-8">
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => setIsAddProductOpen(false)}
                            >
                              Cancel
                            </Button>
                            <Button type="submit">Add Product</Button>
                          </div>
                        </form>
                      </Form>
                    </ScrollArea>
                  </DialogContent>
                </Dialog>
              </CardHeader>

              <CardContent>
                <ProductTable/>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Riders Tab */}
          <TabsContent value="riders">
            <Card className="border-border/40 bg-card/50 backdrop-blur-sm">
              <CardHeader>
                <CardTitle>Rider Management</CardTitle>
                <CardDescription>
                  Manage delivery riders and their availability
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Rider</TableHead>
                      <TableHead>Active Jobs</TableHead>
                      <TableHead>Delivered</TableHead>
                      <TableHead>Delivered Value</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {isLoadingRiders && (
                      <TableRow>
                        <TableCell
                          colSpan={6}
                          className="text-center text-muted-foreground py-8"
                        >
                          Loading riders…
                        </TableCell>
                      </TableRow>
                    )}
                    {!isLoadingRiders && riders.length === 0 && (
                      <TableRow>
                        <TableCell
                          colSpan={6}
                          className="text-center text-muted-foreground py-8"
                        >
                          No delivery partners registered yet.
                        </TableCell>
                      </TableRow>
                    )}
                    {riders.map((rider) => (
                      <TableRow key={rider._id}>
                        <TableCell>
                          <div>
                            <div className="font-medium">{rider.name}</div>
                            <div className="text-sm text-muted-foreground">
                              {rider.phone ?? rider.email}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>{rider.activeDeliveries}</TableCell>
                        <TableCell>{rider.totalDeliveries}</TableCell>
                        <TableCell>{money(rider.totalDeliveredValue)}</TableCell>
                        <TableCell>
                          <Badge
                            variant={rider.isActive ? "default" : "secondary"}
                          >
                            {rider.isActive ? "Available" : "Offline"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="outline"
                            size="sm"
                            title={
                              rider.isActive ? "Set offline" : "Set available"
                            }
                            onClick={() =>
                              toggleRiderAvailability(
                                rider._id,
                                !rider.isActive
                              )
                            }
                          >
                            <UserCheck className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Analytics Tab */}
          <TabsContent value="analytics">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card className="border-border/40 bg-card/50 backdrop-blur-sm">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <TrendingUp className="h-5 w-5" />
                    Order Trends
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="flex justify-between">
                      <span>Today&apos;s Orders</span>
                      <span className="font-medium">{todaysOrders}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Average Order Value</span>
                      <span className="font-medium">
                        {money(
                          stats.deliveredOrders > 0
                            ? stats.totalRevenue / stats.deliveredOrders
                            : 0
                        )}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Completion Rate</span>
                      <span className="font-medium">
                        {stats.totalOrders > 0
                          ? (
                              (stats.deliveredOrders / stats.totalOrders) *
                              100
                            ).toFixed(1)
                          : "0.0"}
                        %
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-border/40 bg-card/50 backdrop-blur-sm">
                <CardHeader>
                  <CardTitle>Popular Products</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {popularProducts.length === 0 && (
                      <p className="text-sm text-muted-foreground">
                        No sales recorded yet.
                      </p>
                    )}
                    {popularProducts.map((product, index) => (
                      <div
                        key={product.name}
                        className="flex items-center justify-between"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 bg-primary/20 rounded-full flex items-center justify-center text-sm font-medium">
                            {index + 1}
                          </div>
                          <span className="font-medium">{product.name}</span>
                        </div>
                        <span className="text-sm text-muted-foreground">
                          {product.quantity} sold
                        </span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
