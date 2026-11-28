import { useState, useEffect, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { Badge } from '@/components/ui/Badge';
import {
  SearchIcon,
  BarcodeIcon,
  CreditCardIcon,
  BanknoteIcon,
  ShoppingCartIcon,
  PrinterIcon,
  Trash2Icon,
} from 'lucide-react';
import { formatCurrency } from '@/utils/format';
import { useAuthStore } from '@/stores/authStore';

const QUICK_AMOUNTS = ['20k', '50k', '100k', '200k', '500k', 'Vừa đủ'] as const;

const formatNumberWithSeparator = (value: string): string => {
  const numeric = value.replace(/[^\d]/g, '');
  if (!numeric) return '';
  return Number(numeric).toLocaleString('vi-VN');
};

const parseAmountKey = (amount: string): number => {
  if (amount === 'Vừa đủ') return 0;
  return Number(amount.slice(0, -1)) * 1000;
};

export const POSScreenPage = () => {
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'qr'>('cash');
  const [cashGivenRaw, setCashGivenRaw] = useState<string>('');
  const user = useAuthStore((state) => state.user);
  const cashierName = user?.fullName || user?.username || '—';
  const barcodeInputRef = useRef<HTMLInputElement>(null);

  const cartTotal = 0;
  const cashGivenNumeric = Number(cashGivenRaw.replace(/[^\d]/g, '')) || 0;
  const changeAmount = Math.max(cashGivenNumeric - cartTotal, 0);
  const isCartEmpty = true;
  const isCashEnough = paymentMethod === 'qr' || cashGivenNumeric >= cartTotal;

  const displayedCashGiven = formatNumberWithSeparator(cashGivenRaw);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // F1 - Focus barcode input
      if (e.key === 'F1') {
        e.preventDefault();
        barcodeInputRef.current?.focus();
      }
      // F9 - Trigger payment confirmation
      if (e.key === 'F9') {
        e.preventDefault();
        if (!isCartEmpty && (paymentMethod === 'qr' || isCashEnough)) {
          const paymentButton = document.querySelector('button[class*="bg-primary-600"]') as HTMLButtonElement;
          paymentButton?.click();
        }
      }
      // Escape - Clear focus / close modals
      if (e.key === 'Escape') {
        e.preventDefault();
        const activeElement = document.activeElement;
        if (activeElement && (activeElement.tagName === 'INPUT' || activeElement.tagName === 'BUTTON')) {
          (activeElement as HTMLElement).blur();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isCartEmpty, isCashEnough, paymentMethod]);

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
          {/* Search row */}
          <div className="mb-4 flex items-center gap-3">
            <div className="flex-1 relative">
              <SearchIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-surface-400" />
              <Input
                id="barcodeInput"
                ref={barcodeInputRef}
                placeholder="Quét mã vạch hoặc nhập tên sản phẩm... (F1 để focus)"
                className="pl-10 pr-10 h-11 text-base bg-white"
                autoFocus
              />
              <BarcodeIcon className="absolute right-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-surface-400" />
            </div>
            <button
              type="button"
              className="inline-flex items-center justify-center gap-1.5 px-4 h-11 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-lg hover:bg-danger-50 hover:text-danger-600 hover:border-danger-200 transition-colors shrink-0"
            >
              <Trash2Icon className="h-4 w-4" />
              <span>Xóa giỏ</span>
            </button>
          </div>

          {/* Cart Table */}
          <Card className="flex flex-col h-full min-h-[460px]">
            <CardHeader className="pb-3 border-b border-gray-100">
              <CardTitle className="flex items-center justify-between text-base">
                <span>Giỏ hàng</span>
                <Badge variant="outline" className="bg-primary-50 text-primary-700 border-primary-200">
                  0 món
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
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={6} className="text-center text-surface-500 py-24">
                      <div className="flex flex-col items-center gap-2">
                        <ShoppingCartIcon className="h-12 w-12 text-surface-300" />
                        <span className="font-medium text-gray-600">Giỏ hàng trống</span>
                        <p className="text-sm text-gray-400">Quét mã vạch để thêm sản phẩm</p>
                      </div>
                    </TableCell>
                  </TableRow>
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
                  <span className="text-base font-semibold text-surface-900">{formatCurrency(cartTotal)}</span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-primary-50/80 px-4 py-3 border border-primary-100">
                  <span className="text-sm font-medium text-surface-700">Khách cần trả</span>
                  <span className="text-2xl font-bold text-primary-600">{formatCurrency(cartTotal)}</span>
                </div>
              </div>

              {/* Payment method selection */}
              <div className="space-y-2">
                <span className="block text-sm font-medium text-surface-900">Phương thức thanh toán</span>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('cash')}
                    className={`flex items-center justify-center gap-2 h-11 px-3 rounded-lg text-sm transition-all ${
                      paymentMethod === 'cash'
                        ? 'border-2 border-primary-600 bg-primary-50/60 text-primary-700 font-semibold shadow-xs'
                        : 'border border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    <BanknoteIcon className="h-4 w-4 shrink-0" />
                    <span>Tiền mặt</span>
                  </button>
                  <button
                    type="button"
                    disabled
                    className="flex items-center justify-between gap-1.5 h-11 px-3 rounded-lg text-sm border border-gray-200 bg-gray-50 text-gray-400 cursor-not-allowed"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <CreditCardIcon className="h-4 w-4 shrink-0" />
                      <span>QR Code</span>
                    </span>
                    <span className="text-[11px] bg-gray-200/70 text-gray-500 px-1.5 py-0.5 rounded">
                      Sắp có
                    </span>
                  </button>
                </div>
              </div>

              {/* Cash payment area */}
              {paymentMethod === 'cash' && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="cashInput" className="text-sm font-medium text-surface-900">
                      Tiền khách đưa
                    </Label>
                    <div className="relative">
                      <Input
                        id="cashInput"
                        type="text"
                        placeholder="0"
                        value={displayedCashGiven}
                        onChange={(e) => setCashGivenRaw(e.target.value)}
                        className="h-11 text-right text-base font-semibold pr-8 bg-white border-gray-300 focus:border-primary-600"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-surface-400">
                        đ
                      </span>
                    </div>
                  </div>

                  {/* Quick amount buttons */}
                  <div className="grid grid-cols-3 gap-2">
                    {QUICK_AMOUNTS.map((amount) => (
                      <button
                        key={amount}
                        type="button"
                        onClick={() => {
                          const val = amount === 'Vừa đủ' ? cartTotal : parseAmountKey(amount);
                          setCashGivenRaw(val.toString());
                        }}
                        className="h-9 text-sm font-medium text-gray-700 bg-gray-50 border border-gray-200 rounded-md hover:bg-primary-50 hover:border-primary-300 hover:text-primary-700 active:scale-[0.99] transition-all"
                      >
                        {amount}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-surface-200">
                    <span className="text-sm font-medium text-surface-700">Tiền thừa trả khách</span>
                    <span className="text-lg font-bold text-success-600">{formatCurrency(changeAmount)}</span>
                  </div>
                </div>
              )}

              {/* Action buttons */}
              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  disabled={isCartEmpty || (paymentMethod === 'cash' && !isCashEnough)}
                  className="w-full h-12 bg-primary-600 hover:bg-primary-700 disabled:bg-primary-300 disabled:cursor-not-allowed text-white font-semibold text-sm rounded-lg shadow-xs transition-colors"
                >
                  XÁC NHẬN THANH TOÁN (F9)
                </button>
                <button
                  type="button"
                  className="w-full h-10 inline-flex items-center justify-center gap-1.5 border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 font-medium text-sm rounded-lg transition-colors"
                >
                  <PrinterIcon className="h-4 w-4 text-gray-500" />
                  <span>In hóa đơn</span>
                </button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};