import React from 'react'
import Header from './admin/_components/Header'
import { AuthGuard } from '@/components/auth-guard'

const AdminLayout = ({ children }: { children: React.ReactNode }) => {
  return (
    <AuthGuard requiredRole="admin">
      <div className="admin-layout">
        <Header/>
        <main className="admin-main">{children}</main>
        {/* <footer className="admin-footer">
          <p>© 2023 Admin Panel</p>
        </footer> */}
      </div>
    </AuthGuard>
  )
}

export default AdminLayout
