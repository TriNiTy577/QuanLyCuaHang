import { createBrowserRouter } from 'react-router';
import { AuthLayout } from '@/layouts/AuthLayout';
import { MainLayout } from '@/layouts/MainLayout';
import { POSLayout } from '@/layouts/POSLayout';
import { ProtectedRoute } from '@/router/ProtectedRoute';

// Pages - placeholder imports for Phase 0
import { LoginPage } from '@/pages/auth/LoginPage';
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
  {
    path: '/login',
    element: <AuthLayout />,
    children: [
      { index: true, element: <LoginPage /> },
    ],
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <MainLayout />,
        children: [
          { path: '/dashboard', element: <DashboardPage /> },
          { path: '/users', element: <UsersPage /> },
          { path: '/users/create', element: <UserFormPage /> },
          { path: '/users/:id/edit', element: <UserFormPage /> },
          { path: '/categories', element: <CategoriesPage /> },
          { path: '/skus', element: <SkusPage /> },
          { path: '/skus/create', element: <SkuFormPage /> },
          { path: '/skus/:id/edit', element: <SkuFormPage /> },
          { path: '/skus/import', element: <CsvImportPage /> },
          { path: '/goods-receipts', element: <GoodsReceiptsPage /> },
          { path: '/goods-receipts/create', element: <GoodsReceiptFormPage /> },
          { path: '/goods-receipts/:id', element: <GoodsReceiptDetailPage /> },
          { path: '/goods-receipts/:id/edit', element: <GoodsReceiptFormPage /> },
          { path: '/inventory', element: <InventoryPage /> },
          { path: '/shifts', element: <ShiftsPage /> },
          { path: '/shifts/:id', element: <ShiftDetailPage /> },
          { path: '/shifts/pending', element: <PendingApprovalsPage /> },
        ],
      },
      {
        element: <ProtectedRoute allowedRoles={['CASHIER', 'OWNER']} />,
        children: [
          { element: <POSLayout />, children: [
            { path: '/pos', element: <POSScreenPage /> },
            { path: '/pos/order/:id', element: <OrderDetailPage /> },
          ]},
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
]);