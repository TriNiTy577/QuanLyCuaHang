import { useState, useEffect, useRef, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { cn } from '@/utils/cn';
import {
  SearchIcon,
  BarcodeIcon,
  CreditCardIcon,
  BanknoteIcon,
  ShoppingCartIcon,
  PrinterIcon,
  MinusIcon,
  PlusIcon,
  XIcon,
  ReceiptIcon,
} from 'lucide-react';
import { formatCurrency } from '@/utils/format';
import { useAuthStore } from '@/stores/authStore';
import { CashPaymentModal } from '@/components/pos/CashPaymentModal';
import { OrderHistorySidebar } from '@/components/pos/OrderHistorySidebar';
import { BarcodeScanner } from '@/components/pos/BarcodeScanner';
import { useCreateOrder, useAddOrderItem, useUpdateOrderItem, useDeleteOrderItem, usePayCash } from '@/api/orders';
import type { Order, OrderItem } from '@/types/api';

export const POSScreenPage = () => {
  const queryClient = useQueryClient();
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'qr'>('cash');
  const [cashGivenRaw, setCashGivenRaw] = useState<string>('');
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(true);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const user = useAuthStore((state) => state.user);
  const cashierName = user?.fullName || user?.username || '—';
  const barcodeInputRef = useRef<HTMLInputElement>(null);
  const lastScannedRef = useRef<string>('');

  // Create order on mount
  const createOrderMutation = useCreateOrder({
    onSuccess: (order) => {
      queryClient.setQueryData(['orders', 'current'], order);
    },
  });

  // Current order from query cache
  const currentOrder = queryClient.getQueryData<Order | null>(['orders', 'current']);
  const order = currentOrder ?? { id: 0, status: 'OPEN', items: [], payments: [], total: 0, subtotal: 0, refCode: '', shiftId: 0, createdAt: '' };

  // Mutations
  const addItemMutation = useAddOrderItem();
  const updateItemMutation = useUpdateOrderItem();
  const deleteItemMutation = useDeleteOrderItem();
  const payCashMutation = usePayCash({
    onSuccess: () => {
      queryClient.setQueryData(['orders', 'current'], null);
      setIsPaymentModalOpen(false);
      setCashGivenRaw('');
      // Trigger new order creation
      createOrderMutation.mutate();
    },
  });

  // Ensure order exists on mount
  useEffect(() => {
    if (!currentOrder && !createOrderMutation.isPending) {
      createOrderMutation.mutate();
    }
  }, [currentOrder, createOrderMutation.isPending, createOrderMutation]);

  const addItemToOrder = useCallback(async (code: string) => {
    if (!order.id || order.id === 0) return;
    try {
      await addItemMutation.mutateAsync({ orderId: order.id, data: { code, quantity: 1 } });
    } catch (error) {
      console.error('Failed to add item:', error);
    }
  }, [order.id, addItemMutation]);

  // Handle barcode scan
  const handleScan = useCallback((code: string) => {
    if (code !== lastScannedRef.current) {
      lastScannedRef.current = code;
      setTimeout(() => { lastScannedRef.current = ''; }, 2000);
      addItemToOrder(code);
    }
  }, [addItemToOrder]);

  const updateQuantity = async (itemId: number, quantity: number) => {
    if (quantity <= 0) {
      await deleteItemMutation.mutateAsync({ orderId: order.id, itemId });
      return;
    }
    try {
      await updateItemMutation.mutateAsync({ orderId: order.id, itemId, data: { quantity } });
    } catch (error) {
      console.error('Failed to update quantity:', error);
    }
  };

  const handleConfirmPayment = async (cashGiven: number) => {
    if (!order.id || order.id === 0) return;
    try {
      await payCashMutation.mutateAsync({ orderId: order.id, data: { cash_given: cashGiven } });
    } catch (error) {
      console.error('Failed to process payment:', error);
    }
  };

  const handleBarcodeInput = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const code = (e.currentTarget as HTMLInputElement).value.trim();
      if (code) {
        addItemToOrder(code);
        (e.currentTarget as HTMLInputElement).value = '';
      }
    }
  };

  const formatNumberWithSeparator = (value: string): string => {
    const numeric = value.replace(/[^\d]/g, '');
    if (!numeric) return '';
    return Number(numeric).toLocaleString('vi-VN');
  };

  const displayedCashGiven = formatNumberWithSeparator(cashGivenRaw);
  const cashGivenNumeric = Number(cashGivenRaw.replace(/[^\d]/g, '')) || 0;
  const changeAmount = Math.max(cashGivenNumeric - order.total, 0);
  const isCartEmpty = order.items.length === 0;
  const isCashEnough = paymentMethod === 'qr' || cashGivenNumeric >= order.total;

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isScannerOpen || isPaymentModalOpen) return;

      // F1 - Focus barcode input
      if (e.key === 'F1') {
        e.preventDefault();
        barcodeInputRef.current?.focus();
      }
      // F9 - Open payment modal
      if (e.key === 'F9') {
        e.preventDefault();
        if (!isCartEmpty && (paymentMethod === 'qr' || isCashEnough)) {
          setIsPaymentModalOpen(true);
        }
      }
      // Escape - Clear focus / close modals
      if (e.key === 'Escape') {
        e.preventDefault();
        const activeElement = document.activeElement;
        if (activeElement && (activeElement.tagName === 'INPUT' || activeElement.tagName === 'BUTTON')) {
          (activeElement as HTMLElement).blur();
        }
        setIsPaymentModalOpen(false);
        setIsScannerOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isCartEmpty, isCashEnough, paymentMethod, isScannerOpen, isPaymentModalOpen]);

  const handleSelectHistoryOrder = (selectedOrder: Order) => {
    queryClient.setQueryData(['orders', 'current'], selectedOrder);
    setIsHistoryOpen(false);
  };

  return (
    <div className="flex flex-col h-full">
      {/* POS Header */}
      <div className="mb-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-bold text-surface-900">Điểm bán hàng (POS)</h1>
          <Badge className="bg-success-50 text-success-700 border border-success-200 text-sm leading-none px-2.5 py-1">
            <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-success-600" aria-hidden="true" />
            Ca đang mở
          </Badge>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-surface-600 hidden sm:inline">
            Thu ngân: <span className="font-medium text-surface-900">{cashierName}</span>
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsHistoryOpen(!isHistoryOpen)}
            aria-label={isHistoryOpen ? 'Đóng lịch sử' : 'Mở lịch sử'}
            className="hidden lg:inline-flex"
          >
            <ReceiptIcon className="h-4 w-4" />
            <span>Lịch sử</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsScannerOpen(true)}
            className="hidden lg:inline-flex"
          >
            <BarcodeIcon className="h-4 w-4" />
            <span>Quét mã</span>
          </Button>
          <button
            type="button"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
          >
            <BanknoteIcon className="h-4 w-4 text-gray-500" />
            <span>Đóng ca</span>
          </button>
        </div>
      </div>

      {/* Main Content - 2 column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Column - Search & Cart */}
        <div className="lg:col-span-8 flex flex-col min-w-0">
          {/* Search row */}
          <div className="mb-4 flex items-center gap-3">
            <div className="flex-1 relative">
              <SearchIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-surface-400" />
              <Input
                id="barcodeInput"
                ref={barcodeInputRef}
                placeholder="Quét mã vạch hoặc nhập tên sản phẩm... (F1 để focus, Enter để thêm)"
                className="pl-10 pr-10 h-11 text-base bg-white"
                onKeyDown={handleBarcodeInput}
                autoFocus
              />
              <BarcodeIcon className="absolute right-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-surface-400" />
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsScannerOpen(true)}
              className="shrink-0"
            >
              <BarcodeIcon className="h-4 w-4 mr-1" />
              <span>Quét mã</span>
            </Button>
          </div>

          {/* Cart Table */}
          <Card className="flex flex-col h-full min-h-[460px]">
            <CardHeader className="pb-3 border-b border-gray-100">
              <CardTitle className="flex items-center justify-between text-base">
                <span>Giỏ hàng</span>
                <Badge variant="outline" className="bg-primary-50 text-primary-700 border-primary-200">
                  {order.items.length} món
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 flex-1 overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-gray-50/70">
                    <TableHead className="w-12 text-center">STT</TableHead>
                    <TableHead>Sản phẩm</TableHead>
                    <TableHead className="text-right w-24">SL</TableHead>
                    <TableHead className="text-right w-28">Đơn giá</TableHead>
                    <TableHead className="text-right w-32">Thành tiền</TableHead>
                    <TableHead className="w-12"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {order.items.length === 0 ? (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={6} className="text-center text-surface-500 py-24">
                        <div className="flex flex-col items-center gap-2">
                          <ShoppingCartIcon className="h-12 w-12 text-surface-300" />
                          <span className="font-medium text-gray-600">Giỏ hàng trống</span>
                          <p className="text-sm text-gray-400">Quét mã vạch hoặc nhập mã để thêm sản phẩm</p>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : (
                    order.items.map((item: OrderItem, index: number) => (
                      <TableRow key={item.id} className="hover:bg-gray-50/50">
                        <TableCell className="text-center text-sm text-gray-500">{index + 1}</TableCell>
                        <TableCell className="text-sm">
                          <div className="font-medium text-gray-900">{item.skuName}</div>
                          {item.barcode && (
                            <div className="text-xs text-gray-400">Mã: {item.barcode}</div>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 p-0"
                              onClick={() => updateQuantity(item.id, item.quantity - 1)}
                              disabled={item.quantity <= 1 || updateItemMutation.isPending}
                              aria-label="Giảm số lượng"
                            >
                              <MinusIcon className="h-4 w-4" />
                            </Button>
                            <span className="w-10 text-center font-medium text-gray-900">{item.quantity}</span>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 p-0"
                              onClick={() => updateQuantity(item.id, item.quantity + 1)}
                              disabled={updateItemMutation.isPending}
                              aria-label="Tăng số lượng"
                            >
                              <PlusIcon className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                        <TableCell className="text-right text-sm text-gray-700">{formatCurrency(item.price)}</TableCell>
                        <TableCell className="text-right font-medium text-gray-900">{formatCurrency(item.lineTotal)}</TableCell>
                        <TableCell className="text-center">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="text-gray-400 hover:text-danger-600 hover:bg-danger-50"
                            onClick={() => deleteItemMutation.mutate({ orderId: order.id, itemId: item.id })}
                            disabled={deleteItemMutation.isPending}
                            aria-label="Xóa món"
                          >
                            <XIcon className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>

        {/* Right Column - Payment Card */}
        <div className="lg:col-span-4">
          <Card>
            <CardHeader className="pb-3 border-b border-gray-100">
              <CardTitle className="text-base font-semibold">Thanh toán</CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              {/* Order summary */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-surface-500">Tạm tính</span>
                  <span className="text-base font-semibold text-surface-900">{formatCurrency(order.subtotal)}</span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-primary-50/80 px-4 py-3 border border-primary-100">
                  <span className="text-sm font-medium text-surface-700">Khách cần trả</span>
                  <span className="text-2xl font-bold text-primary-600">{formatCurrency(order.total)}</span>
                </div>
              </div>

              {/* Payment method selection */}
              <div className="space-y-2">
                <span className="block text-sm font-medium text-surface-900">Phương thức thanh toán</span>
                <div className="grid grid-cols-2 gap-2.5">
                  <Button
                    type="button"
                    variant={paymentMethod === 'cash' ? 'default' : 'outline'}
                    className={cn(
                      'h-11 px-3 rounded-lg text-sm transition-all',
                      paymentMethod === 'cash' && 'border-2 border-primary-600 bg-primary-50/60 text-primary-700 font-semibold shadow-xs'
                    )}
                    onClick={() => setPaymentMethod('cash')}
                  >
                    <BanknoteIcon className="h-4 w-4 shrink-0" />
                    <span>Tiền mặt</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled
                    className="h-11 px-3 rounded-lg text-sm border border-gray-200 bg-gray-50 text-gray-400 cursor-not-allowed"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <CreditCardIcon className="h-4 w-4 shrink-0" />
                      <span>QR Code</span>
                    </span>
                    <span className="text-[11px] bg-gray-200/70 text-gray-500 px-1.5 py-0.5 rounded">
                      Sắp có
                    </span>
                  </Button>
                </div>
              </div>

              {/* Cash payment area - only show summary, detailed in modal */}
              {paymentMethod === 'cash' && (
                <div className="space-y-3 p-3 bg-gray-50 rounded-lg">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-600">Tiền khách đưa</span>
                    <span className="font-semibold text-gray-900">{displayedCashGiven || '0'} đ</span>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-gray-200">
                    <span className="text-sm font-medium text-gray-700">Tiền thừa trả khách</span>
                    <span className="text-lg font-bold text-success-600">{formatCurrency(changeAmount)}</span>
                  </div>
                </div>
              )}

              {/* Action buttons */}
              <div className="space-y-2.5 pt-1">
                <Button
                  type="button"
                  className="w-full h-12 bg-primary-600 hover:bg-primary-700 disabled:bg-primary-300 disabled:cursor-not-allowed text-white font-semibold text-sm rounded-lg shadow-xs transition-colors"
                  onClick={() => setIsPaymentModalOpen(true)}
                  disabled={isCartEmpty || (paymentMethod === 'cash' && !isCashEnough)}
                >
                  XÁC NHẬN THANH TOÁN (F9)
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full h-10 inline-flex items-center justify-center gap-1.5 text-gray-700 font-medium text-sm"
                >
                  <PrinterIcon className="h-4 w-4 text-gray-500" />
                  <span>In hóa đơn</span>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Order History Sidebar */}
      <OrderHistorySidebar
        orders={[]}
        isOpen={isHistoryOpen}
        onSelectOrder={handleSelectHistoryOrder}
        currentOrderId={order.id}
      />

      {/* Cash Payment Modal */}
      <CashPaymentModal
        isOpen={isPaymentModalOpen}
        onClose={() => setIsPaymentModalOpen(false)}
        onConfirm={handleConfirmPayment}
        total={order.total}
        isLoading={payCashMutation.isPending}
      />

      {/* Barcode Scanner Modal */}
      <BarcodeScanner
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScan={handleScan}
        title="Quét mã vạch sản phẩm"
      />
    </div>
  );
};