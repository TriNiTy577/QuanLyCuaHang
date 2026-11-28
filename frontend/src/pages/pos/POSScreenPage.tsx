import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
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
  GridIcon,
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
  const [sidePanelOpen, setSidePanelOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'qr'>('cash');
  const [cashGivenRaw, setCashGivenRaw] = useState<string>('');
  const user = useAuthStore((state) => state.user);
  const cashierName = user?.fullName || user?.username || '—';

  const cartTotal = 0;
  const cashGivenNumeric = Number(cashGivenRaw.replace(/[^\d]/g, '')) || 0;
  const changeAmount = Math.max(cashGivenNumeric - cartTotal, 0);
  const isCartEmpty = true;
  const isCashEnough = paymentMethod === 'qr' || cashGivenNumeric >= cartTotal;

  const displayedCashGiven = formatNumberWithSeparator(cashGivenRaw);

  return (
    <div className="flex flex-col h-full">
      {/* POS Header inside content area */}
      <div className="mb-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <h1 className="text-xl font-bold text-surface-900">Điểm bán hàng (POS)</h1>
          <Badge className="bg-success-50 text-success-700 border border-success-200 text-sm leading-none">
            <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-success-600" aria-hidden="true" />
            Ca đang mở
          </Badge>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-surface-600 hidden sm:inline">
            Thu ngân: <span className="font-medium text-surface-900">{cashierName}</span>
          </span>
          <Button variant="outline" size="sm">
            <BanknoteIcon className="h-4 w-4 mr-1" />
            <span className="hidden sm:inline">Đóng ca</span>
          </Button>
        </div>
      </div>

      {/* Mobile side panel toggle */}
      <div className="lg:hidden mb-4">
        <Button
          variant="outline"
          className="w-full justify-start"
          onClick={() => setSidePanelOpen(!sidePanelOpen)}
        >
          <GridIcon className="h-4 w-4 mr-2" />
          {sidePanelOpen ? 'Ẩn thao tác nhanh' : 'Hiện thao tác nhanh'}
        </Button>
      </div>

      {/* Main Content - 2 column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-full min-h-[calc(100vh-8rem)]">
        {/* Left Column - Search & Cart */}
        <div className="lg:col-span-8 flex flex-col h-full min-w-0">
          {/* Search row: input + Xóa giỏ button */}
          <div className="mb-4 flex flex-col lg:flex-row lg:items-center lg:gap-3 gap-2">
            <div className="flex-1 relative">
              <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-surface-400" />
              <Input
                id="barcodeInput"
                placeholder="Quét mã vạch hoặc nhập tên sản phẩm... (F1 để focus)"
                className="pl-10 text-lg"
                autoFocus
              />
              <BarcodeIcon className="absolute right-3 top-1/2 -translate-y-1/2 h-5 w-5 text-surface-400" />
            </div>
            <Button
              className="border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 hover:text-danger-600 hover:border-danger-200 h-11 rounded-lg"
              size="sm"
            >
              <Trash2Icon className="h-4 w-4 mr-1.5" />
              <span className="hidden sm:inline">Xóa giỏ</span>
              <span className="inline sm:hidden">Esc</span>
            </Button>
          </div>

          {/* Cart Table */}
          <Card className="flex-1 flex flex-col min-h-0">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center justify-between">
                Giỏ hàng
                <Badge variant="outline">0 món</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 flex-1 overflow-y-auto max-h-[calc(100vh-30rem)] min-h-[240px]">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12 text-center">STT</TableHead>
                    <TableHead>Sản phẩm</TableHead>
                    <TableHead className="text-right w-20">SL</TableHead>
                    <TableHead className="text-right w-28">Đơn giá</TableHead>
                    <TableHead className="text-right w-32">Thành tiền</TableHead>
                    <TableHead className="w-12"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-surface-500 py-12">
                      <div className="flex flex-col items-center gap-2">
                        <ShoppingCartIcon className="h-12 w-12 text-surface-300" />
                        <span>Giỏ hàng trống</span>
                        <p className="text-sm">Quét mã vạch để thêm sản phẩm</p>
                      </div>
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>

        {/* Right Column - Payment Card only */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          <Card className="flex-1 flex flex-col">
            <CardHeader className="pb-2">
              <CardTitle className="text-base font-semibold">Thanh toán</CardTitle>
            </CardHeader>
            <CardContent className="flex-1 space-y-5 min-h-0">
              {/* Order summary */}
              <div className="space-y-3">
                <div className="flex items-end justify-between gap-2">
                  <span className="text-sm text-surface-500">Tạm tính</span>
                  <span className="text-lg font-bold text-surface-900">{formatCurrency(cartTotal)}</span>
                </div>
                <div className="flex items-baseline justify-between gap-1 rounded-lg bg-primary-50 p-3 border border-primary-100">
                  <span className="text-sm font-medium text-surface-700">Khách cần trả</span>
                  <span className="text-3xl font-bold text-primary-600">{formatCurrency(cartTotal)}</span>
                  <span className="text-xs text-primary-700 font-medium">đ</span>
                </div>
              </div>

              {/* Payment method selection */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-medium text-surface-900">
                  <span>Phương thức thanh toán</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant="outline"
                    className={`w-full justify-start h-11 text-left rounded-lg ${
                      paymentMethod === 'cash'
                        ? 'border-2 border-primary-600 bg-primary-50/60 text-primary-700 font-semibold py-2.5'
                        : 'border border-gray-200 bg-gray-50 text-gray-400 rounded-lg py-2.5'
                    }`}
                    onClick={() => setPaymentMethod('cash')}
                  >
                    <BanknoteIcon className="h-4 w-4 mr-2" />
                    Tiền mặt
                  </Button>
                  <Button
                    variant="outline"
                    className={`w-full justify-start h-11 text-left rounded-lg ${
                      paymentMethod === 'qr'
                        ? 'border-2 border-primary-600 bg-primary-50/60 text-primary-700 font-semibold py-2.5'
                        : 'border border-gray-200 bg-gray-50 text-gray-400 rounded-lg py-2.5 cursor-not-allowed'
                    }`}
                    onClick={() => setPaymentMethod('qr')}
                    disabled
                  >
                    <CreditCardIcon className="h-4 w-4 mr-2" />
                    QR Code
                    <span className="ml-auto text-xs text-gray-400">Sắp có</span>
                  </Button>
                </div>
              </div>

              {/* Cash payment area */}
              {paymentMethod === 'cash' && (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <Label className="text-sm font-medium text-surface-900">Tiền khách đưa (đ)</Label>
                    <div className="relative">
                      <Input
                        id="cashInput"
                        type="text"
                        placeholder="0"
                        value={displayedCashGiven}
                        onChange={(e) => setCashGivenRaw(e.target.value)}
                        className="h-11 text-right pr-8"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-surface-500">đ</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1">
                    {QUICK_AMOUNTS.map((amount) => (
                      <Button
                        key={amount}
                        variant="outline"
                        size="sm"
                        className="h-10 text-sm font-medium border border-gray-200 bg-gray-50 hover:bg-primary-50 hover:border-primary-300 hover:text-primary-700 rounded-md py-1.5"
                        onClick={() => {
                          const val = amount === 'Vừa đủ' ? cartTotal : parseAmountKey(amount);
                          setCashGivenRaw(val.toString());
                        }}
                      >
                        {amount}
                      </Button>
                    ))}
                  </div>

                  <div className="flex items-baseline justify-between pt-2 border-t border-surface-200">
                    <span className="text-sm font-medium text-surface-700">Tiền thừa trả khách</span>
                    <span className="text-lg font-bold text-success-600">{formatCurrency(changeAmount)}</span>
                  </div>
                </div>
              )}

              {/* Action buttons */}
              <div className="space-y-2 pt-1">
                <Button
                  className="w-full h-12 bg-primary-600 hover:bg-primary-700 text-white font-semibold rounded-lg"
                  disabled={isCartEmpty || (paymentMethod === 'cash' && !isCashEnough)}
                >
                  XÁC NHẬN THANH TOÁN (F9)
                </Button>
                <Button
                  variant="outline"
                  className="w-full h-10 border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 rounded-lg"
                >
                  <PrinterIcon className="h-4 w-4 mr-1.5" />
                  <span className="hidden sm:inline">In hóa đơn</span>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};