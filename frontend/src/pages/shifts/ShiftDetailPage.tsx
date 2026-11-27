import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ArrowLeftIcon } from 'lucide-react';
import { Link } from 'react-router';
import { useParams } from 'react-router';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { formatCurrency } from '@/utils/format';

export const ShiftDetailPage = () => {
  const { id } = useParams();

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link to="/shifts">
          <Button variant="ghost" size="icon">
            <ArrowLeftIcon className="h-4 w-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-surface-900">Chi tiết ca #{id}</h1>
          <p className="text-surface-500">Thông tin đối soát tiền mặt</p>
        </div>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Thông tin ca</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-4">
          <div className="space-y-1">
            <p className="text-sm text-surface-500">Thu ngân</p>
            <p className="font-medium">—</p>
          </div>
          <div className="space-y-1">
            <p className="text-sm text-surface-500">Mở ca</p>
            <p className="font-medium">—</p>
          </div>
          <div className="space-y-1">
            <p className="text-sm text-surface-500">Đóng ca</p>
            <p className="font-medium">—</p>
          </div>
          <div className="space-y-1">
            <p className="text-sm text-surface-500">Trạng thái</p>
            <Badge variant="outline">OPEN</Badge>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Đối soát tiền mặt</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-1 p-4 bg-surface-50 rounded-lg">
              <p className="text-sm text-surface-500">Tiền mặt đầu ca</p>
              <p className="text-2xl font-bold text-surface-900">{formatCurrency(0)}</p>
            </div>
            <div className="space-y-1 p-4 bg-surface-50 rounded-lg">
              <p className="text-sm text-surface-500">Doanh thu tiền mặt</p>
              <p className="text-2xl font-bold text-surface-900">{formatCurrency(0)}</p>
            </div>
            <div className="space-y-1 p-4 bg-primary-50 rounded-lg">
              <p className="text-sm text-surface-500">Dự kiến trong két</p>
              <p className="text-2xl font-bold text-primary-700">{formatCurrency(0)}</p>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="countedCash">Tiền thực tế trong két *</Label>
            <Input id="countedCash" type="number" placeholder="Nhập số tiền thực đếm" />
            <p className="text-sm text-surface-500">Ngưỡng chênh lệch cho phép: ±50.000 VNĐ</p>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline">Hủy</Button>
            <Button>Đóng ca</Button>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Đơn hàng trong ca</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Mã đơn</TableHead>
                <TableHead>Thời gian</TableHead>
                <TableHead className="text-right">Tổng tiền</TableHead>
                <TableHead>Thanh toán</TableHead>
                <TableHead>Trạng thái</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell colSpan={5} className="text-center text-surface-500 py-8">
                  Chưa có đơn hàng - Phase 0 placeholder
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
};