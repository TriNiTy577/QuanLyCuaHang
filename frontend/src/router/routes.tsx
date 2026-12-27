import { createBrowserRouter } from 'react-router';
import { getBasePath } from '@/api/client';
import { MainLayout } from '@/layouts/MainLayout';
import { ProtectedRoute } from '@/router/ProtectedRoute';
import { ForbiddenPage } from '@/pages/auth/ForbiddenPage';

import { LoginPage } from '@/pages/auth/LoginPage';
import { RootRedirect } from '@/pages/auth/RootRedirect';
import { DashboardPage } from '@/pages/dashboard/DashboardPage';
import { UsersPage } from '@/pages/users/UsersPage';
import { UserFormPage } from '@/pages/users/UserFormPage';
import { CategoriesPage } from '@/pages/categories/CategoriesPage';
import { SkusPage } from '@/pages/skus/SkusPage';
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
import { QrExceptionsPage } from '@/pages/qr-exceptions/QrExceptionsPage';
import { StockAdjustmentsPage } from '@/pages/stock-adjustments/StockAdjustmentsPage';
import { LabelReprintsPage } from '@/pages/label-reprints/LabelReprintsPage';
import { AlertsPage } from '@/pages/alerts/AlertsPage';
import { ReportsPage } from '@/pages/reports/ReportsPage';
import { AuditLogsPage } from '@/pages/audit-logs/AuditLogsPage';
import { NotFoundPage } from '@/pages/NotFoundPage';

export const router = createBrowserRouter(
  [
    { path: '/', element: <RootRedirect /> },
    { path: '/login', element: <LoginPage /> },

    // WAREHOUSE + OWNER routes
    {
      element: (
        <ProtectedRoute
          allowedRoles={['WAREHOUSE', 'OWNER']}
          notAllowedComponent={<ForbiddenPage allowedRoles={['WAREHOUSE', 'OWNER']} />}
        />
      ),
      children: [
        {
          element: <MainLayout />,
          children: [
            { path: '/goods-receipts', element: <GoodsReceiptsPage /> },
            { path: '/goods-receipts/create', element: <GoodsReceiptFormPage /> },
            { path: '/goods-receipts/:id', element: <GoodsReceiptDetailPage /> },
            { path: '/goods-receipts/:id/edit', element: <GoodsReceiptFormPage /> },
            { path: '/stock-adjustments', element: <StockAdjustmentsPage /> },
            { path: '/label-reprints', element: <LabelReprintsPage /> },
            { path: '/alerts', element: <AlertsPage /> },
          ],
        },
      ],
    },

    // ALL ROLES - Inventory & SKUs read-only
    {
      element: (
        <ProtectedRoute
          allowedRoles={['OWNER', 'CASHIER', 'WAREHOUSE']}
          notAllowedComponent={<ForbiddenPage allowedRoles={['OWNER', 'CASHIER', 'WAREHOUSE']} />}
        />
      ),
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

    // CASHIER + OWNER - POS selling screen
    {
      element: (
        <ProtectedRoute
          allowedRoles={['CASHIER', 'OWNER']}
          notAllowedComponent={<ForbiddenPage allowedRoles={['CASHIER', 'OWNER']} />}
        />
      ),
      children: [
        {
          element: <MainLayout />,
          children: [{ path: '/pos', element: <POSScreenPage /> }],
        },
      ],
    },

    // CASHIER + OWNER - Shifts & Order detail
    {
      element: (
        <ProtectedRoute
          allowedRoles={['CASHIER', 'OWNER']}
          notAllowedComponent={<ForbiddenPage allowedRoles={['CASHIER', 'OWNER']} />}
        />
      ),
      children: [
        {
          element: <MainLayout />,
          children: [
            { path: '/pos/order/:id', element: <OrderDetailPage /> },
            { path: '/shifts', element: <ShiftsPage /> },
            { path: '/shifts/:id', element: <ShiftDetailPage /> },
          ],
        },
      ],
    },

    // OWNER ONLY routes
    {
      element: (
        <ProtectedRoute
          allowedRoles={['OWNER']}
          notAllowedComponent={<ForbiddenPage allowedRoles={['OWNER']} />}
        />
      ),
      children: [
        {
          element: <MainLayout />,
          children: [
            { path: '/dashboard', element: <DashboardPage /> },
            { path: '/users', element: <UsersPage /> },
            { path: '/users/create', element: <UserFormPage /> },
            { path: '/users/:id/edit', element: <UserFormPage /> },
            { path: '/categories', element: <CategoriesPage /> },
            { path: '/skus/import', element: <CsvImportPage /> },
            { path: '/shifts/pending', element: <PendingApprovalsPage /> },
            { path: '/qr-exceptions', element: <QrExceptionsPage /> },
            { path: '/reports', element: <ReportsPage /> },
            { path: '/audit-logs', element: <AuditLogsPage /> },
          ],
        },
      ],
    },

    { path: '*', element: <NotFoundPage /> },
  ],
  {
    basename: getBasePath() || undefined,
  }
);
