import { useState } from 'react';
import { ChevronRightIcon, ReceiptIcon, CreditCardIcon, BanknoteIcon, XIcon, ClockIcon } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { formatCurrency, formatDateTime } from '@/utils/format';
import { cn } from '@/utils/cn';
import type { Order } from '@/types/api';

interface OrderHistorySidebarProps {
  orders: Order[];
  isOpen: boolean;
  onSelectOrder: (order: Order) => void;
  currentOrderId?: number;
}
const STATUS_CONFIG = {
  OPEN: {
    label: 'Đang xử lý',
    className: 'bg-warning-50 text-warning-700 border-warning-200',
  },
  DRAFT: {
    label: 'Giỏ nháp',
    className: 'bg-gray-50 text-gray-700 border-gray-200',
  },
  AWAITING_QR: {
    label: 'Chờ chuyển khoản',
    className: 'bg-warning-50 text-warning-700 border-warning-200',
  },
  PENDING_REVIEW: {
    label: 'Chờ đối chiếu',
    className: 'bg-warning-50 text-warning-700 border-warning-200',
  },
  PAID: {
    label: 'Đã thanh toán',
    className: 'bg-success-50 text-success-700 border-success-200',
  },
  CANCELLED: {
    label: 'Đã hủy',
    className: 'bg-gray-50 text-gray-700 border-gray-200',
  },
} as const;
const PAYMENT_METHOD_ICONS = {
  CASH: BanknoteIcon,
  QR: CreditCardIcon,
} as const;

export const OrderHistorySidebar = ({
  orders,
  isOpen,
  onSelectOrder,
  currentOrderId,
}: OrderHistorySidebarProps) => {
  const [isCollapsed, setIsCollapsed] = useState(false);

  // Sort orders: newest first
  const sortedOrders = [...orders].sort((a, b) =>
    new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  if (!isOpen && isCollapsed) return null;

  return (
    <>
      {/* Toggle button (shown on mobile or when collapsed) */}
      {(isCollapsed || window.innerWidth < 1024) && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={cn(
            'fixed bottom-4 right-4 z-40 lg:hidden',
            isCollapsed ? 'rounded-full' : 'rounded-r-none rounded-l-lg'
          )}
          onClick={() => setIsCollapsed(!isCollapsed)}
          aria-label={isCollapsed ? 'Mở lịch sử đơn hàng' : 'Đóng lịch sử đơn hàng'}
          aria-expanded={!isCollapsed}
        >
          {isCollapsed ? (
            <ChevronRightIcon className="h-5 w-5" />
          ) : (
            <>
              <ReceiptIcon className="h-5 w-5 mr-1" />
              <span className="hidden sm:inline">Lịch sử</span>
            </>
          )}
        </Button>
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed lg:relative inset-y-0 right-0 z-40 w-80 bg-white border-l border-gray-200 shadow-xl transform transition-transform duration-300 ease-in-out lg:shadow-none lg:border-l lg:translate-x-0',
          isOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0',
          isCollapsed && 'translate-x-full lg:translate-x-0'
        )}
        aria-label="Lịch sử đơn hàng"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-200 bg-gray-50">
          <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
            <ReceiptIcon className="h-5 w-5 text-primary-600" />
            Lịch sử đơn hàng
            {orders.length > 0 && (
              <Badge variant="outline" className="bg-primary-50 text-primary-700 border-primary-200 ml-2">
                {orders.length}
              </Badge>
            )}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setIsCollapsed(true)}
            aria-label="Đóng lịch sử"
          >
            <XIcon className="h-5 w-5" />
          </Button>
        </div>

        {/* Order List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2 max-h-[calc(100vh-120px)]">
          {sortedOrders.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full min-h-[200px] text-center text-gray-500 px-4">
              <ReceiptIcon className="h-12 w-12 text-gray-300 mb-3" />
              <p className="font-medium">Chưa có đơn hàng</p>
              <p className="text-sm">Đơn hàng sẽ hiển thị tại đây sau khi tạo</p>
            </div>
          ) : (
            sortedOrders.map((order) => {
              const statusConfig = STATUS_CONFIG[order.status];
              const isCurrent = order.id === currentOrderId;
              const paymentMethod = order.payments[0]?.method ?? 'CASH';
              const PaymentIcon = PAYMENT_METHOD_ICONS[paymentMethod];

              return (
                <Button
                  key={order.id}
                  type="button"
                  variant={isCurrent ? 'default' : 'ghost'}
                  className={cn(
                    'w-full text-left p-3 rounded-lg transition-all',
                    isCurrent && 'bg-primary-50 border-primary-200 shadow-sm'
                  )}
                  onClick={() => onSelectOrder(order)}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-medium text-gray-900 truncate">{order.refCode}</span>
                        <Badge className={statusConfig.className}>
                          {statusConfig.label}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-2 text-sm text-gray-500">
                        <ClockIcon className="h-3.5 w-3.5 shrink-0" />
                        <span>{formatDateTime(order.createdAt)}</span>
                        <span className="mx-1">·</span>
                        <PaymentIcon className="h-3.5 w-3.5 shrink-0" />
                        <span className="capitalize">{paymentMethod.toLowerCase()}</span>
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <div className="font-semibold text-gray-900">
                        {formatCurrency(order.total)}
                      </div>
                      {order.status === 'PAID' && order.paidAt && (
                        <div className="text-xs text-success-600 mt-0.5">
                          Đã thanh toán {formatDateTime(order.paidAt)}
                        </div>
                      )}
                    </div>
                  </div>
                  {order.items.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-gray-100 text-sm text-gray-500">
                      <span className="font-medium">{order.items.length} món</span>
                      {order.items.length > 2 && (
                        <span> · +{order.items.length - 2} món khác</span>
                      )}
                    </div>
                  )}
                </Button>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-gray-200 bg-gray-50">
          <div className="flex items-center justify-between text-sm text-gray-500">
            <span>Tổng: {orders.length} đơn</span>
            <span className="font-medium text-gray-900">
              {formatCurrency(orders.reduce((sum, o) => sum + o.total, 0))}
            </span>
          </div>
        </div>
      </aside>

      {/* Overlay for mobile */}
      {isOpen && window.innerWidth < 1024 && (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={() => setIsCollapsed(true)}
          aria-hidden="true"
        />
      )}
    </>
  );
};