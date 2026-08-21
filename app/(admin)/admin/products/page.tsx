"use client";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/convex/_generated/api";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "convex/react";
import { Package, Plus, Search, Upload, X } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useDropzone } from "react-dropzone";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import * as z from "zod";
import ProductTable from "../_components/ProductTable";
import { money, PageHeader, StatCard } from "../_components/admin-ui";

const CATEGORIES = [
  "fruits",
  "vegetables",
  "dairy",
  "meat",
  "bakery",
  "beverages",
];

const formSchema = z.object({
  name: z.string().min(1, "Product name is required"),
  description: z.string().min(1, "Product description is required"),
  category: z.string().min(1, "Category is required"),
  price: z.coerce.number().min(1, "Price must be greater than 0"),
  stock_quantity: z.coerce.number().min(0, "Stock quantity cannot be negative"),
  images: z.array(z.string()).min(1, "At least one image is required"),
});

export default function AdminProductsPage() {
  const products = useQuery(api.products.getProducts);
  const addProduct = useMutation(api.products.createProduct);

  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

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
      const previews = acceptedFiles.map((file) => URL.createObjectURL(file));
      setUploadedFiles((prev) => [...prev, ...acceptedFiles]);
      setImagePreviews((prev) => [...prev, ...previews]);
      form.setValue("images", [...form.getValues("images"), ...previews], {
        shouldValidate: true,
      });
    },
    [form]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { "image/*": [".jpeg", ".png", ".jpg", ".gif", ".webp"] },
    multiple: true,
    maxSize: 5 * 1024 * 1024,
  });

  const removeImage = (index: number) => {
    const nextFiles = uploadedFiles.filter((_, i) => i !== index);
    const nextPreviews = imagePreviews.filter((_, i) => i !== index);
    setUploadedFiles(nextFiles);
    setImagePreviews(nextPreviews);
    form.setValue("images", nextPreviews, { shouldValidate: true });
  };

  // Revoke object URLs on unmount so previews don't leak.
  useEffect(
    () => () => imagePreviews.forEach((url) => URL.revokeObjectURL(url)),
    [imagePreviews]
  );

  const stats = useMemo(() => {
    const all = products ?? [];
    return {
      total: all.length,
      outOfStock: all.filter((p) => p.stock_quantity <= 0).length,
      lowStock: all.filter((p) => p.stock_quantity > 0 && p.stock_quantity <= 10)
        .length,
      inventoryValue: all.reduce(
        (sum, p) => sum + p.price * p.stock_quantity,
        0
      ),
    };
  }, [products]);

  const onSubmit = async (values: z.infer<typeof formSchema>) => {
    if (uploadedFiles.length === 0) {
      toast.error("Please upload at least one image.");
      return;
    }

    const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
    const uploadPreset = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET;
    if (!cloudName || !uploadPreset) {
      toast.error("Cloudinary is not configured.");
      return;
    }

    setSubmitting(true);
    const toastId = toast.loading("Uploading images…");

    try {
      const uploadedUrls: string[] = [];
      for (const file of uploadedFiles) {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("upload_preset", uploadPreset);

        const response = await fetch(
          `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
          { method: "POST", body: formData }
        );
        if (!response.ok) {
          throw new Error(`Failed to upload ${file.name}`);
        }
        const data = await response.json();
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

      toast.success("Product added", { id: toastId });
      setIsOpen(false);
      form.reset();
      setUploadedFiles([]);
      setImagePreviews([]);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to add product",
        { id: toastId }
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Products"
        description="Your own catalogue — vendor products are managed by each business."
        actions={
          <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                Add product
              </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[90vh] max-w-2xl overflow-hidden">
              <DialogHeader>
                <DialogTitle>Add product</DialogTitle>
                <DialogDescription>
                  Images upload to Cloudinary, then the product is written to
                  Convex.
                </DialogDescription>
              </DialogHeader>

              <ScrollArea className="max-h-[68vh] pr-4">
                <Form {...form}>
                  <form
                    onSubmit={form.handleSubmit(onSubmit)}
                    className="space-y-5 pb-2"
                  >
                    <div className="grid gap-4 md:grid-cols-2">
                      <FormField
                        control={form.control}
                        name="name"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Product name</FormLabel>
                            <FormControl>
                              <Input placeholder="e.g. Fresh bananas" {...field} />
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
                                {CATEGORIES.map((category) => (
                                  <SelectItem key={category} value={category}>
                                    {category[0].toUpperCase() +
                                      category.slice(1)}
                                  </SelectItem>
                                ))}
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
                          <FormLabel>Description</FormLabel>
                          <FormControl>
                            <Textarea rows={3} {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="images"
                      render={() => (
                        <FormItem>
                          <FormLabel>Images</FormLabel>
                          <div
                            {...getRootProps()}
                            className={`cursor-pointer rounded-lg border-2 border-dashed p-6 text-center transition-colors ${
                              isDragActive
                                ? "border-primary bg-primary/5"
                                : "border-border hover:border-muted-foreground/50"
                            }`}
                          >
                            <input {...getInputProps()} />
                            <Upload className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
                            <p className="text-sm text-muted-foreground">
                              Drop images here or click to browse — max 5MB each
                            </p>
                          </div>

                          {imagePreviews.length > 0 && (
                            <div className="mt-3 grid grid-cols-3 gap-3 md:grid-cols-4">
                              {imagePreviews.map((preview, index) => (
                                <div key={preview} className="group relative">
                                  <div className="relative h-24 w-full overflow-hidden rounded-lg border">
                                    <Image
                                      src={preview}
                                      alt={`Preview ${index + 1}`}
                                      fill
                                      className="object-cover"
                                    />
                                  </div>
                                  <Button
                                    type="button"
                                    size="icon"
                                    variant="destructive"
                                    className="absolute -right-2 -top-2 h-6 w-6"
                                    onClick={() => removeImage(index)}
                                  >
                                    <X className="h-3 w-3" />
                                  </Button>
                                </div>
                              ))}
                            </div>
                          )}
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <div className="grid gap-4 md:grid-cols-2">
                      <FormField
                        control={form.control}
                        name="price"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Price (Rwf)</FormLabel>
                            <FormControl>
                              <Input
                                type="number"
                                min={0}
                                {...field}
                                onChange={(event) =>
                                  field.onChange(Number(event.target.value))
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
                            <FormLabel>Stock quantity</FormLabel>
                            <FormControl>
                              <Input
                                type="number"
                                min={0}
                                {...field}
                                onChange={(event) =>
                                  field.onChange(
                                    parseInt(event.target.value, 10) || 0
                                  )
                                }
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setIsOpen(false)}
                      >
                        Cancel
                      </Button>
                      <Button type="submit" disabled={submitting}>
                        {submitting ? "Saving…" : "Add product"}
                      </Button>
                    </div>
                  </form>
                </Form>
              </ScrollArea>
            </DialogContent>
          </Dialog>
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Products"
          value={stats.total}
          icon={Package}
          loading={products === undefined}
        />
        <StatCard
          label="Low stock"
          value={stats.lowStock}
          hint="10 units or fewer"
          tone={stats.lowStock > 0 ? "warning" : "default"}
          loading={products === undefined}
        />
        <StatCard
          label="Out of stock"
          value={stats.outOfStock}
          tone={stats.outOfStock > 0 ? "danger" : "default"}
          loading={products === undefined}
        />
        <StatCard
          label="Inventory value"
          value={money(stats.inventoryValue)}
          loading={products === undefined}
        />
      </div>

      <Card>
        <CardHeader className="flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Catalogue</CardTitle>
            <CardDescription>Every product you sell directly.</CardDescription>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search products"
              className="pl-8"
            />
          </div>
        </CardHeader>
        <CardContent>
          <ProductTable search={search} />
        </CardContent>
      </Card>
    </div>
  );
}
