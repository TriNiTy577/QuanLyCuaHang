import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { Badge } from '@/components/ui/Badge';
import { SearchIcon, BarcodeIcon, CreditCardIcon, CashIcon, PlusIcon, Trash2Icon, MinusIcon, CheckIcon } from 'lucide-react';
import { formatCurrency } from '@/utils/format';

export const POSScreenPage = () => {
  return (
    <div className="h-screen flex flex-col">
      {/* Header */}
      <div className="bg-surface-100 border-b border-surface-200 px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <h1 className="text-xl font-bold text-surface-900">Điểm bán hàng (POS)</h1>
            <Badge variant="outline" className="text-sm">Ca đang mở</Badge>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm text-surface-600">Thu ngân: —</span>
            <Button variant="outline" size="sm">
              <CashIcon className="h-4 w-4 mr-1" />
              Đóng ca
            </Button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Panel - Product Search & Cart */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Barcode Scanner Input */}
          <div className="p-4 border-b border-surface-200 bg-surface-50">
            <Label htmlFor="barcodeInput" className="sr-only">Quét mã vạch</Label>
            <div className="relative">
              <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-surface-400" />
              <Input
                id="barcodeInput"
                placeholder="Quét mã vạch hoặc nhập tên sản phẩm... (F1 để focus)"
                className="pl-10 text-lg"
                autoFocus
              />
              <BarcodeIcon className="absolute right-3 top-1/2 -translate-y-1/2 h-5 w-5 text-surface-400" />
            </div>
          </div>

          {/* Cart Table */}
          <div className="flex-1 overflow-y-auto p-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center justify-between">
                  Giỏ hàng
                  <Badge variant="outline">0 món</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10"></TableHead>
                      <TableHead>Sản phẩm</TableHead>
                      <TableHead className="text-right w-24">SL</TableHead>
                      <TableHead className="text-right w-32">Đơn giá</TableHead>
                      <TableHead className="text-right w-36">Thành tiền</TableHead>
                      <TableHead className="w-10"></TableHead>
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

          {/* Payment Summary */}
          <div className="border-t border-surface-200 p-4 bg-surface-50">
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-1 md:col-span-2">
                <p className="text-sm text-surface-500">Tạm tính</p>
                <p className="text-2xl font-bold text-surface-900">{formatCurrency(0)}</p>
              </div>
              <div className="space-y-1 p-4 bg-primary-50 rounded-lg">
                <p className="text-sm text-surface-500">Tổng cộng</p>
                <p className="text-3xl font-bold text-primary-700">{formatCurrency(0)}</p>
              </div>
            </div>
            <div className="mt-4 flex gap-2">
              <Button variant="outline" className="flex-1" size="lg">
                <CashIcon className="h-5 w-5 mr-2" />
                Tiền mặt (F9)
              </Button>
              <Button variant="outline" className="flex-1" size="lg">
                <CreditCardIcon className="h-5 w-5 mr-2" />
                QR Code
              </Button>
            </div>
          </div>
        </div>

        {/* Right Panel - Quick Actions / Categories */}
        <div className="w-80 border-l border-surface-200 bg-surface-50 overflow-y-auto hidden lg:block">
          <div className="p-4">
            <h3 className="font-semibold text-surface-900 mb-3">Thao tác nhanh</h3>
            <div className="space-y-2">
              <Button variant="outline" className="w-full justify-start">
                <PlusIcon className="h-4 w-4 mr-2" />
                Món thường bán
              </Button>
              <Button variant="outline" className="w-full justify-start">
                <SearchIcon className="h-4 w-4 mr-2" />
                Tìm sản phẩm
              </Button>
              <Button variant="outline" className="w-full justify-start">
                <MinusIcon className="h-4 w-4 mr-2" />
                Giảm giá
              </Button>
              <Button variant="outline" className="w-full justify-start">
                <Trash2Icon className="h-4 w-4 mr-2" />
                Xóa giỏ hàng
              </Button>
              <Button variant="outline" className="w-full justify-start">
                <CheckIcon className="h-4 w-4 mr-2" />
                Giỏ hàng treo
              </Button>
            </div>
          </div>
          <div className="p-4 border-t border-surface-200">
            <h3 className="font-semibold text-surface-900 mb-3">Danh mục</h3>
            <div className="space-y-1">
              <Button variant="ghost" className="w-full justify-start text-sm">Tất cả</Button>
              <Button variant="ghost" className="w-full justify-start text-sm">Đồ ăn</Button>
              <Button variant="ghost" className="w-full justify-start text-sm">Đồ uống</Button>
              <Button variant="ghost" className="w-full justify-start text-sm">Khác</Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// Need to import ShoppingCartIcon
import { ShoppingCartIcon } from 'lucide-react';