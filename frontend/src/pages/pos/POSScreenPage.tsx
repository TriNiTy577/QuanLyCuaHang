import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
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
  QrCodeIcon,
  BanknoteIcon,
  ShoppingCartIcon,
  PrinterIcon,
  MinusIcon,
  PlusIcon,
  XIcon,
  Trash2Icon,
  ClockIcon,
  Volume2Icon,
  VolumeXIcon,
} from 'lucide-react';
import { formatCurrency, formatDateTime } from '@/utils/format';
import { useAuthStore } from '@/stores/authStore';
import { CashPaymentModal } from '@/components/pos/CashPaymentModal';
import { QrPaymentModal } from '@/components/pos/QrPaymentModal';
import { BarcodeScanner } from '@/components/pos/BarcodeScanner';
import { OpenShiftDialog } from '@/components/features/shifts/OpenShiftDialog';
import { useCurrentShift } from '@/api/shifts';
import {
  useCreateOrder,
  useAddOrderItem,
  useUpdateOrderItem,
  useDeleteOrderItem,
  usePayCash,
  useCancelOrder,
} from '@/api/orders';
import { useCreateQrPayment, type QrPaymentInitResponse } from '@/api/sprint3to5';
import { useSkus } from '@/api/skus';
import type { Order, OrderItem, Sku } from '@/types/api';
import { useToast } from '@/components/ui/Toast';

let sharedAudioCtx: AudioContext | null = null;

function playBeep(type: 'ok' | 'err') {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }
    const osc = sharedAudioCtx.createOscillator();
    const gain = sharedAudioCtx.createGain();
    osc.connect(gain);
    gain.connect(sharedAudioCtx.destination);
    osc.type = type === 'ok' ? 'sine' : 'square';
    osc.frequency.value = type === 'ok' ? 1046 : 260;
    gain.gain.value = 0.06;
    osc.start();
    osc.stop(sharedAudioCtx.currentTime + (type === 'ok' ? 0.08 : 0.16));
  } catch {
    // ignore audio errors
  }
}

const DEFAULT_AMOUNTS = [10000, 20000, 50000, 100000, 200000, 500000];

function getSmartCashSuggestions(total: number): number[] {
  if (total <= 0) return DEFAULT_AMOUNTS;

  const candidates = new Set<number>();
  const steps = [5000, 10000, 20000, 50000, 100000, 200000, 500000];
  for (const step of steps) {
    const rounded = Math.ceil(total / step) * step;
    if (rounded > total) candidates.add(rounded);
  }
  for (const bill of DEFAULT_AMOUNTS) {
    if (bill > total) candidates.add(bill);
  }

  const list = Array.from(candidates).sort((a, b) => a - b).slice(0, 6);
  return list.length > 0 ? list : DEFAULT_AMOUNTS;
}

export const POSScreenPage = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [cashGivenRaw, setCashGivenRaw] = useState<string>('');
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isCancelConfirmOpen, setIsCancelConfirmOpen] = useState(false);
  const [openShiftModal, setOpenShiftModal] = useState(false);
  const [qrModalData, setQrModalData] = useState<QrPaymentInitResponse | null>(null);
  const [lastReceipt, setLastReceipt] = useState<{
    refCode: string;
    total: number;
    method: 'CASH' | 'QR';
    cashGiven?: number;
    changeAmount?: number;
    bankTxnId?: string | null;
    items: OrderItem[];
    paidAt: string;
  } | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [soundOn, setSoundOn] = useState(true);

  const user = useAuthStore((state) => state.user);
  const cashierName = user?.fullName || user?.username || '—';
  const barcodeInputRef = useRef<HTMLInputElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const lastScannedRef = useRef<string>('');

  // Debounce tìm kiếm 180ms để giảm request trùng lặp nhưng không ảnh hưởng quét mã Enter
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 180);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  // Cổng kiểm tra ca đang mở thật (AC9.1, AC9.2)
  const {
    data: currentShift,
    isLoading: shiftLoading,
    refetch: refetchShift,
  } = useCurrentShift({ retry: false });

  useEffect(() => {
    if (!shiftLoading && !currentShift) {
      setOpenShiftModal(true);
    } else if (currentShift) {
      setOpenShiftModal(false);
    }
  }, [shiftLoading, currentShift]);

  const { data: skusData } = useSkus(
    { q: debouncedQuery || undefined, size: 10 },
    { enabled: debouncedQuery.length > 0 && !!currentShift }
  );
  const searchResults = skusData?.data || [];

  const [order, setOrder] = useState<Order | null>(null);
  const orderItems = useMemo(
    () => (order && Array.isArray(order.items) ? order.items : []),
    [order]
  );
  const totalAmount = order?.total ?? 0;
  const totalQty = useMemo(
    () => orderItems.reduce((sum, item) => sum + item.quantity, 0),
    [orderItems]
  );

  const createOrderMutation = useCreateOrder();
  const addItemMutation = useAddOrderItem();
  const updateItemMutation = useUpdateOrderItem();
  const deleteItemMutation = useDeleteOrderItem();
  const cancelOrderMutation = useCancelOrder();
  const payCashMutation = usePayCash();
  const createQrMutation = useCreateQrPayment();

  const focusBarcode = useCallback(() => {
    setTimeout(() => barcodeInputRef.current?.focus(), 40);
  }, []);

  const shiftId = currentShift?.id;
  useEffect(() => {
    if (shiftId && !openShiftModal) barcodeInputRef.current?.focus();
  }, [shiftId, openShiftModal]);

  const paymentBusy = useRef(false);
  const invalidateAfterSale = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['shifts'] });
    queryClient.invalidateQueries({ queryKey: ['inventory'] });
    queryClient.invalidateQueries({ queryKey: ['skus'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    queryClient.invalidateQueries({ queryKey: ['alerts'] });
    queryClient.invalidateQueries({ queryKey: ['orders'] });
    queryClient.invalidateQueries({ queryKey: ['shift-orders'] });
  }, [queryClient]);

  const ensureDraftOrder = useCallback(async (): Promise<number | null> => {
    if (!currentShift) {
      setOpenShiftModal(true);
      toast({ title: 'Chưa mở ca', description: 'Vui lòng mở ca trước khi bán hàng', variant: 'error' });
      return null;
    }
    if (order && order.id > 0 && order.status !== 'PAID' && order.status !== 'CANCELLED') {
      return order.id;
    }
    try {
      const newOrder = await createOrderMutation.mutateAsync();
      setCashGivenRaw('');
      setOrder(newOrder);
      return newOrder.id;
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Không thể tạo đơn hàng mới';
      toast({ title: 'Lỗi', description: msg, variant: 'error' });
      return null;
    }
  }, [currentShift, order, createOrderMutation, toast]);

  const addItemToOrder = useCallback(
    async (code: string): Promise<{ ok: boolean; message?: string }> => {
      const activeId = await ensureDraftOrder();
      if (!activeId) return { ok: false, message: 'Chưa mở ca bán hàng' };
      try {
        const updated = await addItemMutation.mutateAsync({ orderId: activeId, data: { code, quantity: 1 } });
        setOrder(updated);
        setSearchQuery('');
        setDebouncedQuery('');
        setIsDropdownOpen(false);
        if (soundOn) playBeep('ok');
        focusBarcode();
        return { ok: true };
      } catch (error: unknown) {
        if (soundOn) playBeep('err');
        const msg = error instanceof Error ? error.message : 'Không thể thêm sản phẩm';
        toast({ title: 'Lỗi quét mã', description: msg, variant: 'error' });
        setSearchQuery('');
        setDebouncedQuery('');
        focusBarcode();
        return { ok: false, message: msg };
      }
    },
    [ensureDraftOrder, addItemMutation, soundOn, toast, focusBarcode]
  );

  const addSkuIdToOrder = useCallback(
    async (skuId: number) => {
      const activeId = await ensureDraftOrder();
      if (!activeId) return;
      try {
        const updated = await addItemMutation.mutateAsync({ orderId: activeId, data: { sku_id: skuId, quantity: 1 } });
        setOrder(updated);
        setSearchQuery('');
        setDebouncedQuery('');
        setIsDropdownOpen(false);
        if (soundOn) playBeep('ok');
        focusBarcode();
      } catch (error: unknown) {
        if (soundOn) playBeep('err');
        const msg = error instanceof Error ? error.message : 'Không thể thêm sản phẩm';
        toast({ title: 'Lỗi', description: msg, variant: 'error' });
        focusBarcode();
      }
    },
    [ensureDraftOrder, addItemMutation, soundOn, toast, focusBarcode]
  );

  const handleScan = useCallback(
    async (code: string): Promise<{ ok: boolean; message?: string }> => {
      if (code === lastScannedRef.current) {
        return { ok: false, message: 'Mã vừa được quét, vui lòng đợi 1 giây' };
      }
      lastScannedRef.current = code;
      setTimeout(() => {
        lastScannedRef.current = '';
      }, 1200);
      return await addItemToOrder(code);
    },
    [addItemToOrder]
  );

  const updateQuantity = async (itemId: number, quantity: number) => {
    if (!order) return;
    try {
      const updated =
        quantity <= 0
          ? await deleteItemMutation.mutateAsync({ orderId: order.id, itemId })
          : await updateItemMutation.mutateAsync({ orderId: order.id, itemId, data: { quantity } });
      setOrder(updated);
      focusBarcode();
    } catch (error: unknown) {
      if (soundOn) playBeep('err');
      const msg = error instanceof Error ? error.message : 'Không đủ hàng trong kho';
      toast({ title: 'Không thể cập nhật số lượng', description: msg, variant: 'error' });
    }
  };

  const handleDeleteItem = async (itemId: number) => {
    if (!order) return;
    try {
      const updated = await deleteItemMutation.mutateAsync({ orderId: order.id, itemId });
      setOrder(updated);
      focusBarcode();
    } catch (error: unknown) {
      toast({
        title: 'Lỗi',
        description: error instanceof Error ? error.message : 'Không thể xóa dòng',
        variant: 'error',
      });
    }
  };

  const handleCancelOrder = async () => {
    if (!order || order.id <= 0) return;
    try {
      await cancelOrderMutation.mutateAsync(order.id);
      setOrder(null);
      setCashGivenRaw('');
      setIsCancelConfirmOpen(false);
      toast({ title: 'Đã hủy đơn', description: `Đơn ${order.refCode} đã được hủy`, variant: 'success' });
      focusBarcode();
    } catch (error: unknown) {
      toast({
        title: 'Lỗi',
        description: error instanceof Error ? error.message : 'Không thể hủy đơn',
        variant: 'error',
      });
    }
  };

  const handleConfirmCashPayment = useCallback(
    async (cashGiven: number) => {
      if (paymentBusy.current || !order || order.id <= 0 || cashGiven < totalAmount || qrModalData) return;
      paymentBusy.current = true;
      const snapshotItems = [...orderItems];
      try {
        const paid = await payCashMutation.mutateAsync({ orderId: order.id, data: { cash_given: cashGiven } });
        if (soundOn) playBeep('ok');
        setLastReceipt({
          refCode: paid.refCode,
          total: paid.total,
          method: 'CASH',
          cashGiven,
          changeAmount: Math.max(0, cashGiven - paid.total),
          items: snapshotItems,
          paidAt: paid.paidAt || new Date().toISOString(),
        });
        setOrder(null);
        setCashGivenRaw('');
        setIsPaymentModalOpen(false);
        invalidateAfterSale();
        toast({
          title: 'Thanh toán tiền mặt thành công',
          description: `Đơn ${paid.refCode} · Tiền thối: ${formatCurrency(Math.max(0, cashGiven - paid.total))}`,
          variant: 'success',
        });
        focusBarcode();
      } catch (error: unknown) {
        if (soundOn) playBeep('err');
        toast({
          title: 'Thanh toán thất bại',
          description: error instanceof Error ? error.message : 'Lỗi thanh toán',
          variant: 'error',
        });
      } finally {
        paymentBusy.current = false;
      }
    },
    [order, qrModalData, totalAmount, orderItems, payCashMutation, soundOn, invalidateAfterSale, toast, focusBarcode]
  );

  const handleStartQrPayment = async () => {
    if (paymentBusy.current || !order || order.id <= 0 || orderItems.length === 0) return;
    paymentBusy.current = true;
    try {
      const qrInit = await createQrMutation.mutateAsync(order.id);
      setQrModalData(qrInit);
    } catch (error: unknown) {
      if (soundOn) playBeep('err');
      toast({
        title: 'Không tạo được mã QR',
        description: error instanceof Error ? error.message : 'Lỗi tạo QR',
        variant: 'error',
      });
    } finally {
      paymentBusy.current = false;
    }
  };

  const formatNumberWithSeparator = (value: string): string => {
    const numeric = value.replace(/[^\d]/g, '');
    if (!numeric) return '';
    return Number(numeric).toLocaleString('vi-VN');
  };

  const cashGivenNumeric = Number(cashGivenRaw.replace(/[^\d]/g, '')) || 0;
  const isCashEntered = cashGivenRaw.trim() !== '' && cashGivenNumeric > 0;
  const isCashEnough = isCashEntered && cashGivenNumeric >= totalAmount && totalAmount > 0;
  const changeAmount = isCashEnough ? cashGivenNumeric - totalAmount : 0;
  const isCartEmpty = orderItems.length === 0;
  const quickAmounts = useMemo(() => getSmartCashSuggestions(totalAmount), [totalAmount]);

  const handleBarcodeInput = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const code = searchQuery.trim();
      if (
        isDropdownOpen &&
        debouncedQuery === code &&
        searchResults.length > 0 &&
        highlightedIndex >= 0 &&
        highlightedIndex < searchResults.length
      ) {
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

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Phím tắt POS chuẩn: F2 focus ô quét, F9 thanh toán tiền mặt, Esc hủy/đóng
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (paymentBusy.current || isScannerOpen || isPaymentModalOpen || isCancelConfirmOpen || !!qrModalData || openShiftModal) return;

      if (e.key === 'F2') {
        e.preventDefault();
        barcodeInputRef.current?.focus();
      } else if (e.key === 'F9') {
        e.preventDefault();
        if (!isCartEmpty) {
          if (isCashEnough) {
            void handleConfirmCashPayment(cashGivenNumeric);
          } else {
            setIsPaymentModalOpen(true);
          }
        }
      } else if (e.key === 'Escape') {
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
  }, [
    isCartEmpty,
    isCashEnough,
    cashGivenNumeric,
    handleConfirmCashPayment,
    isScannerOpen,
    isPaymentModalOpen,
    isCancelConfirmOpen,
    qrModalData,
    openShiftModal,
    isDropdownOpen,
  ]);

  return (
    <div className="flex flex-col h-full">
      {/* Header POS */}
      <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h1 className="text-lg font-bold tracking-tight text-surface-900">Bán hàng (POS)</h1>
          {currentShift ? (
            <Badge className="bg-success-50 text-success-700 border border-success-200 text-xs font-medium px-2.5 py-0.5">
              <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-success-600" />
              Ca #{currentShift.id} · Đang mở
            </Badge>
          ) : (
            <Badge variant="warning" className="text-xs px-2.5 py-0.5">
              <ClockIcon className="h-3.5 w-3.5 mr-1" />
              Chưa mở ca
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-surface-500 hidden sm:inline mr-1">
            Thu ngân: <strong className="text-surface-800">{cashierName}</strong>
          </span>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => setSoundOn((v) => !v)}
            aria-label={soundOn ? 'Tắt âm thanh quét' : 'Bật âm thanh quét'}
            title={soundOn ? 'Tắt âm thanh quét' : 'Bật âm thanh quét'}
          >
            {soundOn ? (
              <Volume2Icon className="h-4 w-4 text-primary-600" />
            ) : (
              <VolumeXIcon className="h-4 w-4 text-surface-400" />
            )}
          </Button>
          {currentShift ? (
            <Link to={`/shifts/${currentShift.id}`}>
              <Button variant="outline" size="sm">Đóng ca</Button>
            </Link>
          ) : (
            <Button size="sm" onClick={() => setOpenShiftModal(true)}>Mở ca ngay</Button>
          )}
        </div>
      </div>

      {/* Layout 2 cột */}
      <div className="no-print grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Cột trái (70%): Quét mã + Giỏ hàng */}
        <div className="lg:col-span-8 flex flex-col min-w-0">
          <div className="mb-3 relative" ref={searchContainerRef}>
            <div className="flex items-center gap-2">
              <div className="flex-1 relative">
                <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-surface-400" />
                <Input
                  id="barcodeInput"
                  ref={barcodeInputRef}
                  disabled={!currentShift}
                  placeholder="Quét mã vạch hoặc tìm tên sản phẩm..."
                  className="pl-9 pr-10 h-11 text-sm bg-white border-surface-300"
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
                <BarcodeIcon className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-surface-400" />
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={!currentShift}
                onClick={() => setIsScannerOpen(true)}
                className="shrink-0 h-11 px-3.5 bg-white"
              >
                <BarcodeIcon className="h-4 w-4 mr-1.5" />
                <span>Camera</span>
              </Button>
            </div>

            {isDropdownOpen && searchQuery.trim() === debouncedQuery && debouncedQuery.length > 0 && searchResults.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1 bg-white rounded-lg shadow-lg border border-surface-200 z-50 max-h-80 overflow-y-auto">
                {searchResults.map((sku: Sku, idx: number) => (
                  <div
                    key={sku.id}
                    className={cn(
                      'flex items-center justify-between px-3.5 py-2.5 cursor-pointer border-b border-surface-100 last:border-none',
                      idx === highlightedIndex ? 'bg-primary-50 text-primary-900' : 'hover:bg-surface-50'
                    )}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      addSkuIdToOrder(sku.id);
                    }}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                  >
                    <div className="min-w-0 flex-1 pr-4">
                      <div className="text-sm font-medium text-surface-900 truncate">{sku.name}</div>
                      <div className="flex items-center gap-2 text-xs text-surface-500 mt-0.5 tabular-nums">
                        <span>{sku.barcode || sku.internalCode}</span>
                        <span>·</span>
                        <span>{sku.unit}</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <div className="text-sm font-semibold text-primary-700">{formatCurrency(sku.price)}</div>
                      <div className={cn('text-xs mt-0.5', sku.currentStock > 0 ? 'text-success-700' : 'text-danger-600')}>
                        Tồn: {sku.currentStock}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <Card className="flex flex-col flex-1 min-h-[460px] border-surface-200 shadow-card">
            <CardHeader className="py-2.5 px-4 border-b border-surface-200">
              <CardTitle className="flex items-center justify-between text-sm font-semibold text-surface-900">
                <span className="flex items-center gap-2">
                  <span>Giỏ hàng</span>
                  {order?.refCode && (
                    <span className="font-mono text-xs font-medium text-surface-500">#{order.refCode}</span>
                  )}
                </span>
                <div className="flex items-center gap-2 tabular-nums">
                  <Badge variant="outline" className="bg-surface-50 text-surface-700 border-surface-200 font-medium">
                    {orderItems.length} dòng · {totalQty} sp
                  </Badge>
                </div>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 flex-1 overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-surface-50 border-b border-surface-200">
                    <TableHead className="w-11 text-center text-xs">#</TableHead>
                    <TableHead className="text-xs">Sản phẩm</TableHead>
                    <TableHead className="text-right w-32 text-xs">SL</TableHead>
                    <TableHead className="text-right w-28 text-xs">Đơn giá</TableHead>
                    <TableHead className="text-right w-32 text-xs">Thành tiền</TableHead>
                    <TableHead className="w-11 text-center text-xs" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orderItems.length === 0 ? (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={6} className="text-center text-surface-500 py-20">
                        <div className="flex flex-col items-center gap-1.5">
                          <ShoppingCartIcon className="h-10 w-10 text-surface-300" />
                          <span className="text-sm font-medium text-surface-700">Chưa có sản phẩm trong đơn</span>
                          <p className="text-xs text-surface-400">Quét mã vạch hoặc nhấn F2 để tìm theo tên</p>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : (
                    orderItems.map((item: OrderItem, index: number) => (
                      <TableRow key={item.id} className="h-10 hover:bg-surface-50/80 border-b border-surface-100">
                        <TableCell className="py-2 text-center text-xs text-surface-500 tabular-nums">
                          {index + 1}
                        </TableCell>
                        <TableCell className="py-2 text-sm">
                          <div className="font-medium text-surface-900 leading-snug">{item.skuName}</div>
                          {item.barcode && (
                            <div className="text-[11px] text-surface-400 font-mono">{item.barcode}</div>
                          )}
                        </TableCell>
                        <TableCell className="py-2 text-right">
                          <div className="inline-flex items-center rounded-md border border-surface-200 bg-white">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 rounded-none rounded-l-md p-0"
                              onClick={() => updateQuantity(item.id, item.quantity - 1)}
                              disabled={updateItemMutation.isPending}
                              aria-label="Giảm số lượng"
                            >
                              <MinusIcon className="h-3.5 w-3.5" />
                            </Button>
                            <span className="w-9 text-center text-sm font-semibold tabular-nums text-surface-900">
                              {item.quantity}
                            </span>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 rounded-none rounded-r-md p-0"
                              onClick={() => updateQuantity(item.id, item.quantity + 1)}
                              disabled={updateItemMutation.isPending}
                              aria-label="Tăng số lượng"
                            >
                              <PlusIcon className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                        <TableCell className="py-2 text-right text-sm tabular-nums text-surface-600">
                          {formatCurrency(item.price)}
                        </TableCell>
                        <TableCell className="py-2 text-right text-sm font-semibold tabular-nums text-surface-900">
                          {formatCurrency(item.lineTotal)}
                        </TableCell>
                        <TableCell className="py-2 text-center">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="text-surface-400 hover:text-danger-600 hover:bg-danger-50 h-7 w-7"
                            onClick={() => handleDeleteItem(item.id)}
                            disabled={deleteItemMutation.isPending}
                            aria-label="Xóa món"
                          >
                            <Trash2Icon className="h-3.5 w-3.5" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
            <div className="px-4 py-2 border-t border-surface-200 bg-surface-50/70 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-surface-500">
              <span><kbd className="px-1.5 py-0.5 rounded bg-white border border-surface-200 font-mono text-surface-700">F2</kbd> Quét / Tìm hàng</span>
              <span><kbd className="px-1.5 py-0.5 rounded bg-white border border-surface-200 font-mono text-surface-700">Enter</kbd> Thêm món</span>
              <span><kbd className="px-1.5 py-0.5 rounded bg-white border border-surface-200 font-mono text-surface-700">F9</kbd> Thu tiền mặt</span>
              <span><kbd className="px-1.5 py-0.5 rounded bg-white border border-surface-200 font-mono text-surface-700">Esc</kbd> Hủy đơn</span>
            </div>
          </Card>
        </div>

        {/* Cột phải (30%): Thanh toán Tiền mặt & QR */}
        <div className="lg:col-span-4 flex flex-col">
          <Card className="flex flex-col flex-1 border-surface-200 shadow-card">
            <CardHeader className="py-2.5 px-4 border-b border-surface-200">
              <CardTitle className="text-sm font-semibold text-surface-900">Thanh toán</CardTitle>
            </CardHeader>
            <CardContent className="p-4 space-y-3.5 flex-1 flex flex-col justify-between">
              <div className="space-y-3">
                {/* Tổng tiền tương phản cao */}
                <div className="rounded-lg bg-surface-900 text-white px-4 py-3 flex items-center justify-between">
                  <div>
                    <span className="block text-xs text-surface-300">Khách cần trả</span>
                    <span className="text-[11px] text-surface-400 tabular-nums">{totalQty} sản phẩm</span>
                  </div>
                  <span className="text-2xl font-bold tracking-tight tabular-nums">
                    {formatCurrency(totalAmount)}
                  </span>
                </div>

                {/* Khu vực nhập tiền mặt */}
                <div className="space-y-2.5 p-3 bg-surface-50 rounded-lg border border-surface-200">
                  <div className="space-y-1">
                    <label htmlFor="posCashGiven" className="text-xs font-medium text-surface-700">
                      Tiền khách đưa
                    </label>
                    <div className="relative">
                      <Input
                        id="posCashGiven"
                        type="text"
                        inputMode="numeric"
                        disabled={isCartEmpty}
                        placeholder="0"
                        value={formatNumberWithSeparator(cashGivenRaw)}
                        onChange={(e) => setCashGivenRaw(e.target.value.replace(/[^\d]/g, ''))}
                        onFocus={(e) => e.target.select()}
                        className="h-10 text-right text-base font-semibold tabular-nums pr-8 bg-white border-surface-300"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-medium text-surface-400">
                        đ
                      </span>
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant={cashGivenNumeric === totalAmount && totalAmount > 0 ? 'default' : 'outline'}
                    disabled={isCartEmpty}
                    className="w-full h-9 text-xs font-semibold tabular-nums bg-white"
                    onClick={() => setCashGivenRaw(totalAmount.toString())}
                  >
                    Đưa vừa đủ ({formatCurrency(totalAmount)})
                  </Button>

                  <div className="grid grid-cols-3 gap-1.5">
                    {quickAmounts.map((amt) => (
                      <Button
                        key={amt}
                        type="button"
                        disabled={isCartEmpty}
                        variant={cashGivenNumeric === amt ? 'default' : 'outline'}
                        size="sm"
                        className={cn(
                          'h-8 text-xs font-medium tabular-nums',
                          cashGivenNumeric !== amt && 'bg-white text-surface-700'
                        )}
                        onClick={() => setCashGivenRaw(amt.toString())}
                      >
                        {(amt / 1000).toLocaleString('vi-VN')}k
                      </Button>
                    ))}
                  </div>

                  <div className="pt-2 border-t border-surface-200 flex items-center justify-between tabular-nums">
                    <span className="text-xs font-medium text-surface-600">Tiền thừa trả khách</span>
                    {isCashEntered && cashGivenNumeric < totalAmount ? (
                      <span className="text-xs font-semibold text-danger-600">
                        Thiếu {formatCurrency(totalAmount - cashGivenNumeric)}
                      </span>
                    ) : (
                      <span className="text-lg font-bold text-success-700">
                        {formatCurrency(changeAmount)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-3 border-t border-surface-200">
                <Button
                  type="button"
                  size="lg"
                  className="w-full h-12 text-sm font-bold"
                  onClick={() => {
                    if (isCashEnough) {
                      void handleConfirmCashPayment(cashGivenNumeric);
                    } else {
                      setIsPaymentModalOpen(true);
                    }
                  }}
                  disabled={isCartEmpty || payCashMutation.isPending || createQrMutation.isPending || (isCashEntered && cashGivenNumeric < totalAmount)}
                >
                  <BanknoteIcon className="h-5 w-5 mr-2" />
                  {payCashMutation.isPending ? 'Đang xử lý...' : 'Thu tiền mặt (F9)'}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  className="w-full h-10 text-sm font-semibold border-primary-300 text-primary-700 hover:bg-primary-50"
                  disabled={isCartEmpty || createQrMutation.isPending || payCashMutation.isPending}
                  onClick={handleStartQrPayment}
                >
                  <QrCodeIcon className="h-4 w-4 mr-2" />
                  {createQrMutation.isPending ? 'Đang tạo mã QR...' : 'Thanh toán QR (giữ tồn 5 phút)'}
                </Button>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!lastReceipt}
                    onClick={() => window.print()}
                    className="w-full h-9 text-xs"
                  >
                    <PrinterIcon className="h-3.5 w-3.5 mr-1.5" />
                    In lại hóa đơn
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full h-9 text-xs text-danger-600 border-danger-200 hover:bg-danger-50"
                    onClick={() => setIsCancelConfirmOpen(true)}
                    disabled={isCartEmpty || cancelOrderMutation.isPending}
                  >
                    <XIcon className="h-3.5 w-3.5 mr-1" />
                    Hủy đơn (Esc)
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Khu vực in hóa đơn (@media print) */}
      {lastReceipt && (
        <div className="hidden print:block print-area text-xs space-y-2 max-w-[80mm]">
          <div className="text-center border-b border-dashed pb-2">
            <p className="font-bold text-sm">CỬA HÀNG TẠP HÓA TAPHOA</p>
            <p>HÓA ĐƠN BÁN LẺ · {lastReceipt.refCode}</p>
            <p>{formatDateTime(lastReceipt.paidAt)} · TN: {cashierName}</p>
          </div>
          <div className="space-y-1">
            {lastReceipt.items.map((it) => (
              <div key={it.id} className="flex justify-between">
                <span>{it.skuName} x{it.quantity}</span>
                <span>{formatCurrency(it.lineTotal)}</span>
              </div>
            ))}
          </div>
          <div className="border-t border-dashed pt-2 space-y-1">
            <div className="flex justify-between font-bold">
              <span>Tổng cộng:</span>
              <span>{formatCurrency(lastReceipt.total)}</span>
            </div>
            <div className="flex justify-between">
              <span>Hình thức:</span>
              <span>{lastReceipt.method === 'CASH' ? 'Tiền mặt' : 'Chuyển khoản QR'}</span>
            </div>
            {lastReceipt.method === 'CASH' && (
              <>
                <div className="flex justify-between">
                  <span>Khách đưa:</span>
                  <span>{formatCurrency(lastReceipt.cashGiven ?? 0)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Tiền thừa:</span>
                  <span>{formatCurrency(lastReceipt.changeAmount ?? 0)}</span>
                </div>
              </>
            )}
            {lastReceipt.bankTxnId && (
              <div className="flex justify-between">
                <span>Mã GD NH:</span>
                <span>{lastReceipt.bankTxnId}</span>
              </div>
            )}
          </div>
          <p className="text-center pt-2">Cảm ơn quý khách!</p>
        </div>
      )}

      {/* Modal Mở ca bắt buộc (AC9.1, AC9.2) */}
      <OpenShiftDialog
        open={openShiftModal}
        onOpenChange={(open) => {
          if (!open && !currentShift) return;
          setOpenShiftModal(open);
          refetchShift();
        }}
      />

      {/* Modal Thanh toán tiền mặt */}
      <CashPaymentModal
        isOpen={isPaymentModalOpen}
        onClose={() => {
          setIsPaymentModalOpen(false);
          focusBarcode();
        }}
        onConfirm={handleConfirmCashPayment}
        total={totalAmount}
        isLoading={payCashMutation.isPending}
      />

      {/* Modal Thanh toán QR động (US-10 & US-11) */}
      <QrPaymentModal
        qrData={qrModalData}
        onClose={(keepDraft) => {
          if (!keepDraft) {
            setOrder(null);
            setCashGivenRaw('');
            queryClient.setQueryData(['orders', 'current'], null);
          }
          setQrModalData(null);
          invalidateAfterSale();
          focusBarcode();
        }}
        onPaid={(paid) => {
          if (soundOn) playBeep('ok');
          setLastReceipt({
            refCode: paid.ref_code,
            total: paid.total_amount,
            method: 'QR',
            bankTxnId: paid.bank_txn_id,
            items: [...orderItems],
            paidAt: new Date().toISOString(),
          });
          setOrder(null);
          setCashGivenRaw('');
          queryClient.setQueryData(['orders', 'current'], null);
          invalidateAfterSale();
        }}
        onSwitchToCash={() => {
          setQrModalData(null);
          setCashGivenRaw('');
          setIsPaymentModalOpen(true);
        }}
        onPrint={() => window.print()}
      />

      <BarcodeScanner
        isOpen={isScannerOpen}
        onClose={() => {
          setIsScannerOpen(false);
          focusBarcode();
        }}
        onScan={handleScan}
        title="Quét mã vạch sản phẩm"
      />

      <ConfirmDialog
        open={isCancelConfirmOpen}
        onOpenChange={setIsCancelConfirmOpen}
        title="Xác nhận hủy đơn hàng"
        description={`Bạn có chắc muốn hủy đơn nháp ${order?.refCode || ''}? Toàn bộ sản phẩm trong giỏ sẽ bị xóa.`}
        confirmText="Hủy đơn"
        cancelText="Quay lại"
        variant="destructive"
        onConfirm={handleCancelOrder}
        isLoading={cancelOrderMutation.isPending}
      />
    </div>
  );
};