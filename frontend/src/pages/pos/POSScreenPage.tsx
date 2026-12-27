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
  MinusIcon,
  PlusIcon,
  Trash2Icon,
  ClockIcon,
  Volume2Icon,
  VolumeXIcon,
} from 'lucide-react';
import { formatCurrency, formatDateTime } from '@/utils/format';
import { useAuthStore } from '@/stores/authStore';
import { CashPaymentModal } from '@/components/pos/CashPaymentModal';
import { QrPaymentModal } from '@/components/pos/QrPaymentModal';
import { QuickProducts } from '@/components/pos/QuickProducts';
import { DiscountDialog } from '@/components/pos/DiscountDialog';
import { BatchSummary } from '@/components/pos/BatchSummary';
import { DraftsDialog } from '@/components/pos/DraftsDialog';
import { TillTools, type ProductGroup, type SoldProduct } from '@/components/pos/TillTools';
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
    discount?: number;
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
  const [toolsOpen, setToolsOpen] = useState(false);
  const [discountOpen, setDiscountOpen] = useState(false);
  const [draftsOpen, setDraftsOpen] = useState(false);
  const [group, setGroup] = useState<ProductGroup | null>(null);
  const [sold, setSold] = useState<SoldProduct[]>([]);
  const recordSale = useCallback((items: OrderItem[]) => {
    setSold(previous => {
      const bySku = new Map(previous.map(row => [row.id, row]));
      for (const item of items) {
        const prior = bySku.get(item.skuId)?.units ?? 0;
        bySku.set(item.skuId, { id: item.skuId, name: item.skuName, units: prior + item.quantity });
      }
      return [...bySku.values()].sort((a, b) => b.units - a.units);
    });
  }, []);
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
  const acceptCart = useCallback((updated: Order) => {
    if (order?.discount && !updated.discount && order.id === updated.id && !discountOpen) {
      setCashGivenRaw('');
      toast({ title: 'Giỏ đã thay đổi', description: 'Đã bỏ mức giảm cũ. Hãy áp dụng lại nếu cần.' });
    }
    setOrder(updated);
  }, [order, discountOpen, toast]);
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

  useEffect(() => {
    if (!shiftLoading) {
      setSold([]);
      setLastReceipt(null);
      setGroup(null);
      setDraftsOpen(false);
      setOrder(null);
      setCashGivenRaw('');
    }
  }, [shiftId, shiftLoading]);

  const paymentBusy = useRef(false);
  const invalidateAfterSale = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['shifts'] });
    queryClient.invalidateQueries({ queryKey: ['inventory'] });
    queryClient.invalidateQueries({ queryKey: ['skus'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    queryClient.invalidateQueries({ queryKey: ['alerts'] });
    queryClient.invalidateQueries({ queryKey: ['orders'] });
    queryClient.invalidateQueries({ queryKey: ['shift-orders'] });
    queryClient.invalidateQueries({ queryKey: ['shift'] });
    queryClient.invalidateQueries({ queryKey: ['report-revenue'] });
    queryClient.invalidateQueries({ queryKey: ['report-qr'] });
  }, [queryClient]);

  const ensureDraftOrder = useCallback(async (): Promise<number | null> => {
    if (!currentShift) {
      setOpenShiftModal(true);
      toast({ title: 'Chưa mở ca', description: 'Vui lòng mở ca trước khi bán hàng', variant: 'error' });
      return null;
    }
    if (order && order.shiftId !== currentShift.id) return null;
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
        acceptCart(updated);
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
    [ensureDraftOrder, addItemMutation, soundOn, toast, focusBarcode, acceptCart]
  );

  const addSkuIdToOrder = useCallback(
    async (skuId: number) => {
      const activeId = await ensureDraftOrder();
      if (!activeId) return;
      try {
        const updated = await addItemMutation.mutateAsync({ orderId: activeId, data: { sku_id: skuId, quantity: 1 } });
        acceptCart(updated);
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
    [ensureDraftOrder, addItemMutation, soundOn, toast, focusBarcode, acceptCart]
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
      acceptCart(updated);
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
      acceptCart(updated);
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
        const paid = await payCashMutation.mutateAsync({ orderId: order.id, data: { cash_given: cashGiven, expected_total: totalAmount } });
        if (soundOn) playBeep('ok');
        recordSale(snapshotItems);
        setLastReceipt({
          refCode: paid.refCode,
          total: paid.total,
          discount: paid.discount,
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
          description: `Đơn ${paid.refCode} · Tiền thừa: ${formatCurrency(Math.max(0, cashGiven - paid.total))}`,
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
    [order, recordSale, qrModalData, totalAmount, orderItems, payCashMutation, soundOn, invalidateAfterSale, toast, focusBarcode]
  );

  const handleStartQrPayment = async () => {
    if (paymentBusy.current || !order || order.id <= 0 || orderItems.length === 0) return;
    paymentBusy.current = true;
    try {
      const qrInit = await createQrMutation.mutateAsync({ orderId: order.id, expected: order.total });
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

  const busy = discountOpen || !!qrModalData || isPaymentModalOpen || createOrderMutation.isPending || addItemMutation.isPending || updateItemMutation.isPending
    || deleteItemMutation.isPending || cancelOrderMutation.isPending || payCashMutation.isPending || createQrMutation.isPending;
  const canPark = !isCartEmpty && order?.status === 'DRAFT' && order.shiftId === shiftId && totalAmount > 0;

  const switchCart = (next: Order | null) => {
    setOrder(next);
    setCashGivenRaw('');
    setSearchQuery('');
    setDebouncedQuery('');
    setIsDropdownOpen(false);
    setDraftsOpen(false);
    setToolsOpen(false);
    setGroup(null);
    queryClient.setQueryData(['orders', 'current'], next);
    focusBarcode();
  };
  const parkCart = () => {
    if (busy || !canPark || !order) return;
    switchCart(null);
    toast({ title: 'Đã treo giỏ ' + order.refCode, description: 'Giỏ treo chưa giữ hàng trong kho.', variant: 'success' });
  };

  const handleBarcodeInput = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (busy || draftsOpen) return;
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
      if (!currentShift || busy || draftsOpen || paymentBusy.current || isScannerOpen || isPaymentModalOpen || isCancelConfirmOpen || !!qrModalData || openShiftModal) return;

      if (e.key === 'F2') {
        e.preventDefault();
        barcodeInputRef.current?.focus();
      } else if (e.key === 'F9') {
        e.preventDefault();
        if (!isCartEmpty && totalAmount > 0) {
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
        } else if (group || toolsOpen) {
          setGroup(null);
          setToolsOpen(false);
        } else if (!isCartEmpty) {
          setIsCancelConfirmOpen(true);
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [
    currentShift, busy, draftsOpen, group, toolsOpen,
    isCartEmpty, totalAmount,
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
    <div className="till-page flex flex-col h-full">
      {/* Header POS */}
      <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h1 className="text-lg font-bold tracking-tight text-surface-900">Quầy bán hàng</h1>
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
          <Button type="button" size="sm" variant="outline" className="lg:hidden" aria-controls="till-tools"
            aria-expanded={toolsOpen} onClick={() => setToolsOpen(v => !v)}>
            {toolsOpen ? 'Ẩn thao tác' : 'Thao tác nhanh'}
          </Button>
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
      <div className="no-print till-workspace">
        {/* Cột trái (70%): Quét mã + Giỏ hàng */}
        <div className="till-main min-w-0 flex flex-col">
          <div className="mb-3 relative" ref={searchContainerRef}>
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1 relative">
                <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-surface-400" />
                <Input
                  id="barcodeInput"
                  aria-label="Quét mã vạch hoặc tìm sản phẩm"
                  ref={barcodeInputRef}
                  disabled={!currentShift}
                  placeholder="Quét mã vạch hoặc tìm tên sản phẩm..."
                  className="pl-9 pr-10 h-12 text-sm bg-white border-surface-300"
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
                disabled={!currentShift || busy}
                onClick={() => setIsScannerOpen(true)}
                className="shrink-0 h-12 px-3 bg-white"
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
                      if (!busy) void addSkuIdToOrder(sku.id);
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

          {group && shiftId && <QuickProducts key={group.id ?? 'all'} group={group} busy={busy}
            onPick={id => void addSkuIdToOrder(id)} onDismiss={() => { setGroup(null); focusBarcode(); }} />}

          <Card className="till-cart flex flex-col flex-1 min-w-0">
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
            <CardContent className="till-cart-body min-h-0 flex-1 p-0">
              {isCartEmpty ? (
                <div className="till-empty flex h-full items-center justify-center gap-3 px-3 text-sm" role="status">
                  <ShoppingCartIcon aria-hidden="true" className="h-6 w-6 shrink-0 text-surface-400" />
                  <div>
                    <p className="font-medium text-surface-700">Chưa có sản phẩm trong đơn</p>
                    <p className="mt-1 text-xs text-surface-600">Quét mã vạch, tìm theo tên hoặc chọn từ danh mục.</p>
                  </div>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="bg-surface-50 border-b border-surface-200">
                      <TableHead className="w-11 text-center text-xs">#</TableHead>
                      <TableHead className="text-xs">Sản phẩm</TableHead>
                      <TableHead className="text-right w-28 text-xs">Số lượng</TableHead>
                      <TableHead className="text-right w-28 text-xs">Đơn giá</TableHead>
                      <TableHead className="text-right w-32 text-xs">Thành tiền</TableHead>
                      <TableHead className="w-11 text-center text-xs"><span className="sr-only">Xóa</span></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {orderItems.map((item: OrderItem, index: number) => (
                      <TableRow key={item.id} className="h-10 hover:bg-surface-50/80 border-b border-surface-100">
                        <TableCell className="py-1 text-center text-xs text-surface-500 tabular-nums">
                          {index + 1}
                        </TableCell>
                        <TableCell className="py-1 text-sm">
                          <div className="font-medium text-surface-900 leading-snug">{item.skuName}</div>
                          <div className="flex flex-wrap items-center gap-x-2">
                            {item.barcode && <span className="text-[11px] text-surface-500 font-mono">{item.barcode}</span>}
                            <BatchSummary item={item} />
                          </div>
                        </TableCell>
                        <TableCell className="py-1 text-right">
                          <div className="inline-flex items-center rounded-md border border-surface-200 bg-white">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 rounded-none rounded-l-md p-0"
                              onClick={() => updateQuantity(item.id, item.quantity - 1)}
                              disabled={busy}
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
                              disabled={busy}
                              aria-label="Tăng số lượng"
                            >
                              <PlusIcon className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap py-1 text-right text-sm tabular-nums text-surface-600">
                          {formatCurrency(item.price)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap py-1 text-right text-sm font-semibold tabular-nums text-surface-900">
                          {formatCurrency(item.lineTotal)}
                        </TableCell>
                        <TableCell className="py-1 text-center">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="text-surface-400 hover:text-danger-600 hover:bg-danger-50 h-7 w-7"
                            onClick={() => handleDeleteItem(item.id)}
                            disabled={busy}
                            aria-label="Xóa sản phẩm"
                          >
                            <Trash2Icon className="h-3.5 w-3.5" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
            <div className="till-hints flex flex-wrap justify-between gap-1 border-t border-surface-200 px-3 py-2 text-xs text-surface-500">
              <span><kbd>F2</kbd> Tìm hàng · <kbd>Enter</kbd> Thêm vào giỏ</span>
              {isCartEmpty ? <span>Ưu tiên xuất lô gần hết hạn khi thanh toán</span>
                : <span className="tabular-nums">Tạm tính {formatCurrency(order?.subtotal ?? totalAmount)}</span>}
            </div>
          </Card>

          <Card className="till-checkout mt-3 p-4 tabular-nums">
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="posCashGiven" className="text-sm font-medium">Tiền khách đưa</label>
                  <div className="relative min-w-0 flex-1">
                    <Input id="posCashGiven" type="text" inputMode="numeric" disabled={isCartEmpty || busy}
                      placeholder="0" value={formatNumberWithSeparator(cashGivenRaw)}
                      onChange={e => setCashGivenRaw(e.target.value.replace(/[^\d]/g, '').slice(0, 15))}
                      onFocus={e => e.target.select()} className="min-w-24 pr-7 text-right text-base font-semibold" />
                    <span className="pointer-events-none absolute right-3 top-2 text-surface-500">₫</span>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Button size="sm" variant="outline" disabled={isCartEmpty || busy} className="px-2"
                    onClick={() => setCashGivenRaw(String(totalAmount))}>Đưa vừa đủ</Button>
                  {quickAmounts.map(amount => (
                    <Button key={amount} type="button" size="sm" className="px-2"
                      variant={cashGivenNumeric === amount ? 'default' : 'outline'} disabled={isCartEmpty || busy}
                      onClick={() => setCashGivenRaw(String(amount))}>
                      {amount % 1000 ? formatCurrency(amount) : (amount / 1000).toLocaleString('vi-VN') + 'k'}
                    </Button>
                  ))}
                </div>
              </div>
              <div className="flex flex-col justify-center gap-2 border-surface-200 sm:border-l sm:pl-4">
                <div className="flex flex-wrap items-baseline justify-between gap-1">
                  {!!order?.discount && <button type="button" className="w-full text-left text-xs font-medium text-primary-700"
                    onClick={() => setDiscountOpen(true)} disabled={busy}>Tạm tính {formatCurrency(order.subtotal)} · Giảm {formatCurrency(order.discount)}</button>}
                  <span className="text-sm font-medium">Khách cần trả</span>
                  <strong className="text-2xl tracking-tight">{formatCurrency(totalAmount)}</strong>
                </div>
                <div aria-live="polite" className="flex flex-wrap items-center justify-between gap-1 text-sm">
                  {isCashEntered && !isCashEnough ? <>
                    <span className="text-danger-700">Còn thiếu</span>
                    <strong className="text-base text-danger-700">{formatCurrency(totalAmount - cashGivenNumeric)}</strong>
                  </> : <>
                    <span>Tiền thừa trả khách</span>
                    <strong className="text-lg text-success-700">{formatCurrency(changeAmount)}</strong>
                  </>}
                </div>
              </div>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <Button size="lg" className="px-2 text-sm" disabled={isCartEmpty || totalAmount <= 0 || busy || !currentShift || (isCashEntered && !isCashEnough)}
                onClick={() => { if (isCashEnough) void handleConfirmCashPayment(cashGivenNumeric); else setIsPaymentModalOpen(true); }}>
                <BanknoteIcon size={18} />{payCashMutation.isPending ? 'Đang xử lý…' : 'Thu tiền mặt (F9)'}
              </Button>
              <Button size="lg" variant="outline" className="px-2 text-sm text-primary-700"
                disabled={isCartEmpty || totalAmount <= 0 || busy || !currentShift} onClick={handleStartQrPayment}>
                <QrCodeIcon size={18} />{createQrMutation.isPending ? 'Đang tạo mã QR…' : 'Thanh toán QR'}
              </Button>
            </div>
          </Card>
        </div>
        <TillTools enabled={!!shiftId} busy={busy} empty={isCartEmpty} canPark={canPark} canPrint={!!lastReceipt}
          mobileOpen={toolsOpen} group={group} sold={sold.slice(0, 3)}
          onGroup={next => { setGroup(next); setToolsOpen(false); setIsDropdownOpen(false); }}
          onAdd={id => { setToolsOpen(false); void addSkuIdToOrder(id); }}
          onSearch={() => { setToolsOpen(false); focusBarcode(); }}
          onDiscount={() => setDiscountOpen(true)}
          onCancel={() => setIsCancelConfirmOpen(true)} onPark={parkCart} onDrafts={() => setDraftsOpen(true)} />
      </div>

      {discountOpen && order && <DiscountDialog order={order}
        onClose={() => { setDiscountOpen(false); focusBarcode(); }}
        onSave={updated => {
          acceptCart(updated);
          setCashGivenRaw('');
          setDiscountOpen(false);
          setToolsOpen(false);
          focusBarcode();
        }} />}
      {draftsOpen && shiftId && <DraftsDialog key={shiftId} shiftId={shiftId}
        onClose={() => { setDraftsOpen(false); focusBarcode(); }} onResume={switchCart} />}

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
            {!!lastReceipt.discount && <>
              <div className="flex justify-between"><span>Tạm tính</span><span>{formatCurrency(lastReceipt.total + lastReceipt.discount)}</span></div>
              <div className="flex justify-between"><span>Giảm giá</span><span>−{formatCurrency(lastReceipt.discount)}</span></div>
            </>}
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

      {/* Đóng hộp thoại vẫn khóa bán hàng cho đến khi mở ca */}
      <OpenShiftDialog
        open={openShiftModal}
        onOpenChange={(open) => {
          setOpenShiftModal(open);
          if (open) void refetchShift();
        }}
      />

      {/* Modal Thanh toán tiền mặt */}
      <CashPaymentModal
        initialCash={cashGivenRaw}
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
          recordSale(orderItems);
          setLastReceipt({
            refCode: paid.ref_code,
            total: paid.total_amount,
            discount: order?.discount,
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