import { AuthGuard } from "@/components/auth-guard";
import type React from "react";
import AdminShell from "./admin/_components/admin-shell";

const AdminLayout = ({ children }: { children: React.ReactNode }) => {
  return (
    <AuthGuard requiredRole="admin">
      <AdminShell>{children}</AdminShell>
    </AuthGuard>
  );
};

export default AdminLayout;
