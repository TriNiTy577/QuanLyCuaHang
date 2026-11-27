import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ArrowLeftIcon, PrinterIcon } from 'lucide-react';
import { Link } from 'react-router';
import { useParams } from 'react-router';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { Badge } from '@/components/ui/Badge';
import { formatCurrency } from '@/utils/format';

export const OrderDetailPage = () => {
  const { id } = useParams();

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link to="/pos">
          <Button variant="ghost" size="icon">
            <ArrowLeftIcon className="h-4 w-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-surface-900">Chi tiết đơn #{id}</h1>
          <p className="text-surface-500">Thông tin đơn hàng và thanh toán</p>
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="outline">
          <PrinterIcon className="h-4 w-4 mr-2" />
          In hóa đơn
        </Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Thông tin đơn hàng</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-4">
          <div className="space-y-1">
            <p className="text-sm text-surface-500">Mã đơn</p>
            <p className="font-medium">HD{id}</p>
          </div>
          <div className="space-y-1">
            <p className="text-sm text-surface-500">Thời gian</p>
            <p className="font-medium">—</p>
          </div>
          <div className="space-y-1">
            <p className="text-sm text-surface-500">Thu ngân</p>
            <p className="font-medium">—</p>
          </div>
          <div className="space-y-1">
            <p className="text-sm text-surface-500">Trạng thái</p>
            <Badge variant="success">PAID</Badge>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Chi tiết sản phẩm</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Sản phẩm</TableHead>
                <TableHead>ĐVT</TableHead>
                <TableHead className="text-right">SL</TableHead>
                <TableHead className="text-right">Đơn giá</TableHead>
                <TableHead className="text-right">Thành tiền</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell colSpan={5} className="text-center text-surface-500 py-8">
                  Chưa có dữ liệu - Phase 0 placeholder
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Thanh toán</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1 p-4 bg-surface-50 rounded-lg">
              <p className="text-sm text-surface-500">Tổng tiền hàng</p>
              <p className="text-xl font-bold text-surface-900">{formatCurrency(0)}</p>
            </div>
            <div className="space-y-1 p-4 bg-primary-50 rounded-lg">
              <p className="text-sm text-surface-500">Thực thu</p>
              <p className="text-xl font-bold text-primary-700">{formatCurrency(0)}</p>
            </div>
          </div>
          <div className="flex items-center justify-between p-4 bg-surface-50 rounded-lg">
            <div className="space-y-1">
              <p className="text-sm text-surface-500">Phương thức</p>
              <Badge variant="outline">CASH</Badge>
            </div>
            <div className="space-y-1 text-right">
              <p className="text-sm text-surface-500">Tiền khách đưa</p>
              <p className="text-xl font-bold text-surface-900">{formatCurrency(0)}</p>
            </div>
            <div className="space-y-1 text-right">
              <p className="text-sm text-surface-500">Tiền thối</p>
              <p className="text-xl font-bold text-success-600">{formatCurrency(0)}</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};