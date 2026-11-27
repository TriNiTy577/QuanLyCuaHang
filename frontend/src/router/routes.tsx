import { createBrowserRouter } from 'react-router';
import { MainLayout } from '@/layouts/MainLayout';
import { ProtectedRoute } from '@/router/ProtectedRoute';
import { ForbiddenPage } from '@/pages/auth/ForbiddenPage';

// Pages - placeholder imports for Phase 0
import { LoginPage } from '@/pages/auth/LoginPage';
import { RootRedirect } from '@/pages/auth/RootRedirect';
import { DashboardPage } from '@/pages/dashboard/DashboardPage';
import { UsersPage } from '@/pages/users/UsersPage';
import { UserFormPage } from '@/pages/users/UserFormPage';
import { CategoriesPage } from '@/pages/categories/CategoriesPage';
import { SkusPage } from '@/pages/skus/SkusPage';
import { SkuFormPage } from '@/pages/skus/SkuFormPage';
import { CsvImportPage } from '@/pages/skus/CsvImportPage';
import { GoodsReceiptsPage } from '@/pages/goods-receipts/GoodsReceiptsPage';
import { GoodsReceiptFormPage } from '@/pages/goods-receipts/GoodsReceiptFormPage';
import { GoodsReceiptDetailPage } from '@/pages/goods-receipts/GoodsReceiptDetailPage';
import { InventoryPage } from '@/pages/inventory/InventoryPage';
import { ShiftsPage } from '@/pages/shifts/ShiftsPage';
import { ShiftDetailPage } from '@/pages/shifts/ShiftDetailPage';
import { PendingApprovalsPage } from '@/pages/shifts/PendingApprovalsPage';
import { POSScreenPage } from '@/pages/pos/POSScreenPage';
import { OrderDetailPage } from '@/pages/pos/OrderDetailPage';
import { NotFoundPage } from '@/pages/NotFoundPage';

export const router = createBrowserRouter([
  // Root redirect - handles loading, unauthenticated, and role-based default route
  { path: '/', element: <RootRedirect /> },
  {
    path: '/login',
    element: <LoginPage />,
  },
  // WAREHOUSE + OWNER routes - Goods Receipts access
  // MUST come before OWNER-only group to avoid route shadowing
  {
    element: <ProtectedRoute allowedRoles={['WAREHOUSE', 'OWNER']} notAllowedComponent={<ForbiddenPage allowedRoles={['WAREHOUSE', 'OWNER']} />} />,
    children: [
      {
        element: <MainLayout />,
        children: [
          { path: '/goods-receipts', element: <GoodsReceiptsPage /> },
          { path: '/goods-receipts/create', element: <GoodsReceiptFormPage /> },
          { path: '/goods-receipts/:id', element: <GoodsReceiptDetailPage /> },
          { path: '/goods-receipts/:id/edit', element: <GoodsReceiptFormPage /> },
        ],
      },
    ],
  },
  // ALL ROLES - Inventory & SKUs read-only access
  // Must come before OWNER-only group (which has write routes)
  {
    element: <ProtectedRoute allowedRoles={['OWNER', 'CASHIER', 'WAREHOUSE']} notAllowedComponent={<ForbiddenPage allowedRoles={['OWNER', 'CASHIER', 'WAREHOUSE']} />} />,
    children: [
      {
        element: <MainLayout />,
        children: [
          { path: '/inventory', element: <InventoryPage /> },
          { path: '/skus', element: <SkusPage /> },
        ],
      },
    ],
  },
  // CASHIER + OWNER routes - POS access (using MainLayout)
  {
    element: <ProtectedRoute allowedRoles={['CASHIER', 'OWNER']} notAllowedComponent={<ForbiddenPage allowedRoles={['CASHIER', 'OWNER']} />} />,
    children: [
      {
        element: <MainLayout />,
        children: [
          { path: '/pos', element: <POSScreenPage /> },
          { path: '/pos/order/:id', element: <OrderDetailPage /> },
        ],
      },
    ],
  },
  // CASHIER + OWNER routes - Shifts access
  // Note: /shifts/pending (OWNER only) is in OWNER-only group below
  // This group handles /shifts and /shifts/:id for CASHIER + OWNER
  {
    element: <ProtectedRoute allowedRoles={['CASHIER', 'OWNER']} notAllowedComponent={<ForbiddenPage allowedRoles={['CASHIER', 'OWNER']} />} />,
    children: [
      {
        element: <MainLayout />,
        children: [
          { path: '/shifts', element: <ShiftsPage /> },
          { path: '/shifts/:id', element: <ShiftDetailPage /> },
        ],
      },
    ],
  },
  // OWNER ONLY routes - exclusive to Owner
  {
    element: <ProtectedRoute allowedRoles={['OWNER']} notAllowedComponent={<ForbiddenPage allowedRoles={['OWNER']} />} />,
    children: [
      {
        element: <MainLayout />,
        children: [
          { path: '/dashboard', element: <DashboardPage /> },
          { path: '/users', element: <UsersPage /> },
          { path: '/users/create', element: <UserFormPage /> },
          { path: '/users/:id/edit', element: <UserFormPage /> },
          { path: '/categories', element: <CategoriesPage /> },
          { path: '/skus/create', element: <SkuFormPage /> },
          { path: '/skus/:id/edit', element: <SkuFormPage /> },
          { path: '/skus/import', element: <CsvImportPage /> },
          // OWNER-specific shift routes - must come after CASHIER+OWNER group
          // to avoid /shifts/:id catching "pending" as an id
          { path: '/shifts/pending', element: <PendingApprovalsPage /> },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
]);