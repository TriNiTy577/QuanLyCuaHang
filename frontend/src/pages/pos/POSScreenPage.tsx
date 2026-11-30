import { useState, useEffect, useRef, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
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
  Trash2Icon,
} from 'lucide-react';
import { formatCurrency } from '@/utils/format';
import { useAuthStore } from '@/stores/authStore';
import { CashPaymentModal } from '@/components/pos/CashPaymentModal';
import { BarcodeScanner } from '@/components/pos/BarcodeScanner';
import { useCreateOrder, useAddOrderItem, useUpdateOrderItem, useDeleteOrderItem, usePayCash, useCancelOrder } from '@/api/orders';
import { useSkus } from '@/api/skus';
import type { Order, OrderItem, Sku } from '@/types/api';
import { useToast } from '@/components/ui/Toast';

export const POSScreenPage = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'qr'>('cash');
  const [cashGivenRaw, setCashGivenRaw] = useState<string>('');
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isCancelConfirmOpen, setIsCancelConfirmOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const user = useAuthStore((state) => state.user);
  const cashierName = user?.fullName || user?.username || '—';
  const barcodeInputRef = useRef<HTMLInputElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const lastScannedRef = useRef<string>('');

  // Fetch SKUs for search autocomplete dropdown
  const { data: skusData } = useSkus(
    { q: searchQuery.trim() || undefined, size: 10 },
    { enabled: searchQuery.trim().length > 0 }
  );
  const searchResults = skusData?.data || [];

  // Create order on mount
  const createOrderMutation = useCreateOrder({
    onSuccess: (order) => {
      queryClient.setQueryData(['orders', 'current'], order);
      setCashGivenRaw('');
    },
  });

  // Current order from query cache
  const currentOrder = queryClient.getQueryData<Order | null>(['orders', 'current']);
  const order = currentOrder ?? { id: 0, status: 'OPEN', items: [], payments: [], total: 0, subtotal: 0, refCode: '', shiftId: 0, createdAt: '' };

  // Mutations
  const addItemMutation = useAddOrderItem();
  const updateItemMutation = useUpdateOrderItem();
  const deleteItemMutation = useDeleteOrderItem();
  const cancelOrderMutation = useCancelOrder({
    onSuccess: () => {
      queryClient.setQueryData(['orders', 'current'], null);
      setCashGivenRaw('');
      setIsCancelConfirmOpen(false);
      toast({
        title: 'Thành công',
        description: 'Đã hủy đơn hàng hiện tại',
        variant: 'success',
      });
      createOrderMutation.mutate();
    },
  });
  const payCashMutation = usePayCash({
    onSuccess: (paidOrder) => {
      queryClient.setQueryData(['orders', 'current'], null);
      setIsPaymentModalOpen(false);
      setCashGivenRaw('');
      toast({
        title: 'Thanh toán thành công',
        description: `Đã hoàn tất đơn hàng ${paidOrder.refCode}`,
        variant: 'success',
      });
      createOrderMutation.mutate();
    },
  });

  // Ensure order exists on mount
  useEffect(() => {
    if (!currentOrder && !createOrderMutation.isPending) {
      createOrderMutation.mutate();
    }
  }, [currentOrder, createOrderMutation.isPending, createOrderMutation]);

  // Audio beep generator for barcode scanning
  const playBeep = () => {
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const oscillator = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(880, audioCtx.currentTime); // A5 note
      gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.15);
      oscillator.connect(gainNode);
      gainNode.connect(audioCtx.destination);
      oscillator.start();
      oscillator.stop(audioCtx.currentTime + 0.15);
    } catch {
      // AudioContext might not be allowed without user gesture or unsupported
    }
  };

  const addItemToOrder = useCallback(async (code: string) => {
    if (!order.id || order.id === 0) return;
    try {
      await addItemMutation.mutateAsync({ orderId: order.id, data: { code, quantity: 1 } });
      playBeep();
      setSearchQuery('');
      setIsDropdownOpen(false);
      barcodeInputRef.current?.focus();
    } catch (error: any) {
      console.error('Failed to add item:', error);
      toast({
        title: 'Lỗi',
        description: error.message || 'Không thể thêm sản phẩm',
        variant: 'error',
      });
    }
  }, [order.id, addItemMutation, toast]);

  const addSkuIdToOrder = useCallback(async (skuId: number) => {
    if (!order.id || order.id === 0) return;
    try {
      await addItemMutation.mutateAsync({ orderId: order.id, data: { sku_id: skuId, quantity: 1 } });
      playBeep();
      setSearchQuery('');
      setIsDropdownOpen(false);
      barcodeInputRef.current?.focus();
    } catch (error: any) {
      console.error('Failed to add item:', error);
      toast({
        title: 'Lỗi',
        description: error.message || 'Không thể thêm sản phẩm',
        variant: 'error',
      });
    }
  }, [order.id, addItemMutation, toast]);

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
    } catch (error: any) {
      console.error('Failed to process payment:', error);
      toast({
        title: 'Lỗi',
        description: error.message || 'Không thể xử lý thanh toán',
        variant: 'error',
      });
    }
  };

  const handleBarcodeInput = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const code = searchQuery.trim();
      if (isDropdownOpen && searchResults.length > 0 && highlightedIndex >= 0 && highlightedIndex < searchResults.length) {
        addSkuIdToOrder(searchResults[highlightedIndex].id);
      } else if (code) {
        addItemToOrder(code);
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (isDropdownOpen && searchResults.length > 0) {
        setHighlightedIndex((prev) => (prev + 1) % searchResults.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (isDropdownOpen && searchResults.length > 0) {
        setHighlightedIndex((prev) => (prev - 1 + searchResults.length) % searchResults.length);
      }
    } else if (e.key === 'Escape') {
      setIsDropdownOpen(false);
    }
  };

  const formatNumberWithSeparator = (value: string): string => {
    const numeric = value.replace(/[^\d]/g, '');
    if (!numeric) return '';
    return Number(numeric).toLocaleString('vi-VN');
  };

  const cashGivenNumeric = Number(cashGivenRaw.replace(/[^\d]/g, '')) || 0;
  const effectiveCashGiven = cashGivenNumeric > 0 ? cashGivenNumeric : order.total;
  const changeAmount = Math.max(effectiveCashGiven - order.total, 0);
  const isCartEmpty = order.items.length === 0;

  // Smart quick amounts calculation based on order total
  const getQuickAmounts = (total: number) => {
    if (total <= 0) return [10000, 20000, 50000, 100000, 200000, 500000];
    const amounts = [total]; // Vừa đủ
    // Add common round bills above total
    const roundBases = [10000, 20000, 50000, 100000, 200000, 500000, 1000000];
    for (const base of roundBases) {
      const rounded = Math.ceil(total / base) * base;
      if (rounded > total && !amounts.includes(rounded)) {
        amounts.push(rounded);
      }
    }
    // Ensure we have at least standard bills if needed
    for (const b of [10000, 20000, 50000, 100000, 200000, 500000]) {
      if (b >= total && !amounts.includes(b)) {
        amounts.push(b);
      }
    }
    return amounts.sort((a, b) => a - b).slice(0, 6);
  };

  const quickAmounts = getQuickAmounts(order.total);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isScannerOpen || isPaymentModalOpen || isCancelConfirmOpen) return;

      // F1 - Focus barcode input
      if (e.key === 'F1') {
        e.preventDefault();
        barcodeInputRef.current?.focus();
      }
      // F9 - Open payment modal or execute payment if cash entered
      if (e.key === 'F9') {
        e.preventDefault();
        if (!isCartEmpty) {
          const finalCash = cashGivenNumeric > 0 ? cashGivenNumeric : order.total;
          if (finalCash >= order.total) {
            handleConfirmPayment(finalCash);
          } else {
            setIsPaymentModalOpen(true);
          }
        }
      }
      // Escape - Clear search or open cancel confirm if cart has items
      if (e.key === 'Escape') {
        e.preventDefault();
        if (isDropdownOpen) {
          setIsDropdownOpen(false);
        } else if (!isCartEmpty) {
          setIsCancelConfirmOpen(true);
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isCartEmpty, cashGivenNumeric, order.total, isScannerOpen, isPaymentModalOpen, isCancelConfirmOpen, isDropdownOpen, order.id]);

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
          {/* Search row with autocomplete dropdown */}
          <div className="mb-4 relative" ref={searchContainerRef}>
            <div className="flex items-center gap-3">
              <div className="flex-1 relative">
                <SearchIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-surface-400" />
                <Input
                  id="barcodeInput"
                  ref={barcodeInputRef}
                  placeholder="Quét mã vạch hoặc gõ tên sản phẩm... (F1 để focus, Enter để thêm)"
                  className="pl-10 pr-10 h-11 text-base bg-white"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setIsDropdownOpen(true);
                    setHighlightedIndex(0);
                  }}
                  onFocus={() => {
                    if (searchQuery.trim().length > 0) setIsDropdownOpen(true);
                  }}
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
                className="shrink-0 h-11 px-4"
              >
                <BarcodeIcon className="h-4 w-4 mr-1.5" />
                <span>Quét mã</span>
              </Button>
            </div>

            {/* Autocomplete Dropdown */}
            {isDropdownOpen && searchQuery.trim().length > 0 && searchResults.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1 bg-white rounded-lg shadow-xl border border-gray-200 z-50 max-h-80 overflow-y-auto">
                {searchResults.map((sku: Sku, idx: number) => (
                  <div
                    key={sku.id}
                    className={cn(
                      'flex items-center justify-between px-4 py-2.5 cursor-pointer border-b border-gray-100 last:border-none transition-colors',
                      idx === highlightedIndex ? 'bg-primary-50 text-primary-900' : 'hover:bg-gray-50'
                    )}
                    onMouseDown={(e) => {
                      e.preventDefault(); // prevent blur
                      addSkuIdToOrder(sku.id);
                    }}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                  >
                    <div className="min-w-0 flex-1 pr-4">
                      <div className="font-medium text-gray-900 truncate">{sku.name}</div>
                      <div className="flex items-center gap-2 text-xs text-gray-500 mt-0.5">
                        <span>Mã: {sku.barcode || sku.internalCode}</span>
                        <span>·</span>
                        <span>ĐVT: {sku.unit}</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-semibold text-primary-600">{formatCurrency(sku.price)}</div>
                      <div className={cn('text-xs mt-0.5', sku.currentStock > 0 ? 'text-success-600' : 'text-danger-600')}>
                        Tồn: {sku.currentStock}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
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
                    <TableHead className="text-right w-36">SL</TableHead>
                    <TableHead className="text-right w-28">Đơn giá</TableHead>
                    <TableHead className="text-right w-32">Thành tiền</TableHead>
                    <TableHead className="w-12 text-center">Xóa</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {order.items.length === 0 ? (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={6} className="text-center text-surface-500 py-24">
                        <div className="flex flex-col items-center gap-2">
                          <ShoppingCartIcon className="h-12 w-12 text-surface-300" />
                          <span className="font-medium text-gray-600">Giỏ hàng trống</span>
                          <p className="text-sm text-gray-400">Quét mã vạch hoặc nhập tên để thêm sản phẩm</p>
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
                            className="text-gray-400 hover:text-danger-600 hover:bg-danger-50 h-8 w-8"
                            onClick={() => deleteItemMutation.mutate({ orderId: order.id, itemId: item.id })}
                            disabled={deleteItemMutation.isPending}
                            aria-label="Xóa món"
                          >
                            <Trash2Icon className="h-4 w-4" />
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

              {/* Cash payment direct input area */}
              {paymentMethod === 'cash' && (
                <div className="space-y-3 p-3.5 bg-gray-50 rounded-xl border border-gray-200">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-medium text-gray-700">
                      <span>Tiền khách đưa</span>
                      <button
                        type="button"
                        className="text-primary-600 hover:underline"
                        onClick={() => {
                          setCashGivenRaw(order.total.toString());
                        }}
                      >
                        Vừa đủ (= tổng)
                      </button>
                    </div>
                    <div className="relative">
                      <Input
                        type="text"
                        placeholder="Nhập tiền khách đưa..."
                        value={formatNumberWithSeparator(cashGivenRaw)}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/[^\d]/g, '');
                          setCashGivenRaw(raw);
                        }}
                        onFocus={(e) => e.target.select()}
                        className="h-11 text-right text-base font-semibold pr-8 bg-white border-gray-300"
                        disabled={isCartEmpty}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-medium text-gray-400">
                        đ
                      </span>
                    </div>
                  </div>

                  {/* Quick amount buttons grid */}
                  <div className="grid grid-cols-3 gap-1.5 pt-1">
                    {quickAmounts.map((amt) => {
                      const isExact = amt === order.total;
                      const isSelected = cashGivenNumeric === amt;
                      return (
                        <Button
                          key={amt}
                          type="button"
                          variant={isSelected ? 'default' : 'outline'}
                          size="sm"
                          className={cn(
                            'h-9 text-xs font-medium bg-white',
                            isExact && 'border-primary-300 text-primary-700 font-semibold',
                            isSelected && 'bg-primary-600 text-white border-primary-600'
                          )}
                          onClick={() => setCashGivenRaw(amt.toString())}
                          disabled={isCartEmpty}
                        >
                          {isExact ? 'Vừa đủ' : formatCurrency(amt).replace('₫', '').trim()}
                        </Button>
                      );
                    })}
                  </div>

                  {/* Change amount or shortfall warning */}
                  <div className="pt-2.5 border-t border-gray-200 flex items-center justify-between">
                    <span className="text-sm font-medium text-gray-700">Tiền thừa trả khách</span>
                    {cashGivenNumeric > 0 && cashGivenNumeric < order.total ? (
                      <span className="text-xs font-bold text-danger-600 animate-pulse">
                        Khách đưa thiếu {formatCurrency(order.total - cashGivenNumeric)}
                      </span>
                    ) : (
                      <span className="text-lg font-bold text-success-600">
                        {formatCurrency(changeAmount)}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Action buttons */}
              <div className="space-y-2.5 pt-1">
                <Button
                  type="button"
                  className="w-full h-12 bg-primary-600 hover:bg-primary-700 disabled:bg-primary-300 disabled:cursor-not-allowed text-white font-semibold text-sm rounded-lg shadow-xs transition-colors"
                  onClick={() => {
                    const finalCash = cashGivenNumeric > 0 ? cashGivenNumeric : order.total;
                    if (finalCash >= order.total) {
                      handleConfirmPayment(finalCash);
                    } else {
                      setIsPaymentModalOpen(true);
                    }
                  }}
                  disabled={isCartEmpty || payCashMutation.isPending}
                >
                  {payCashMutation.isPending ? 'Đang xử lý...' : 'XÁC NHẬN THANH TOÁN (F9)'}
                </Button>

                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full h-10 inline-flex items-center justify-center gap-1.5 text-gray-700 font-medium text-sm bg-white"
                  >
                    <PrinterIcon className="h-4 w-4 text-gray-500" />
                    <span>In hóa đơn</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full h-10 inline-flex items-center justify-center gap-1.5 text-danger-600 border-danger-200 hover:bg-danger-50 font-medium text-sm bg-white"
                    onClick={() => setIsCancelConfirmOpen(true)}
                    disabled={isCartEmpty || cancelOrderMutation.isPending}
                  >
                    <XIcon className="h-4 w-4" />
                    <span>Hủy đơn (Esc)</span>
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Cash Payment Modal (Fallback if needed) */}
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

      {/* Cancel Order Confirm Dialog */}
      <ConfirmDialog
        open={isCancelConfirmOpen}
        onOpenChange={setIsCancelConfirmOpen}
        title="Xác nhận hủy đơn hàng"
        description={`Bạn có chắc chắn muốn hủy đơn hàng hiện tại (${order.refCode || 'Đơn nháp'})? Toàn bộ các sản phẩm trong giỏ sẽ bị xóa.`}
        confirmText="Hủy đơn"
        cancelText="Quay lại"
        variant="destructive"
        onConfirm={() => {
          if (order.id && order.id > 0) {
            cancelOrderMutation.mutate(order.id);
          }
        }}
        isLoading={cancelOrderMutation.isPending}
      />
    </div>
  );
};
