import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { ArrowLeftIcon } from 'lucide-react';
import { Link } from 'react-router';
import { useParams } from 'react-router';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { PlusIcon } from 'lucide-react';

export const GoodsReceiptFormPage = () => {
  const { id } = useParams();
  const isEdit = !!id;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link to="/goods-receipts">
          <Button variant="ghost" size="icon">
            <ArrowLeftIcon className="h-4 w-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-surface-900">
            {isEdit ? 'Chỉnh sửa phiếu nhập' : 'Tạo phiếu nhập mới'}
          </h1>
          <p className="text-surface-500">
            {isEdit ? 'Cập nhật thông tin phiếu nhập kho' : 'Tạo phiếu nhập hàng mới'}
          </p>
        </div>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Thông tin phiếu nhập</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="deliveryNoteNo">Số chứng từ *</Label>
              <Input id="deliveryNoteNo" placeholder="VD: PN-20240115-001" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="receivedAt">Ngày nhập *</Label>
              <Input id="receivedAt" type="datetime-local" />
            </div>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Chi tiết phiếu nhập</CardTitle>
          <Button variant="outline" size="sm">
            <PlusIcon className="h-4 w-4 mr-2" />
            Thêm dòng
          </Button>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Sản phẩm</TableHead>
                <TableHead>Mã vạch</TableHead>
                <TableHead className="text-right">Số lượng</TableHead>
                <TableHead className="text-right">Đơn giá</TableHead>
                <TableHead>Hết hạn</TableHead>
                <TableHead className="text-right">Thành tiền</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell colSpan={7} className="text-center text-surface-500 py-8">
                  Chưa có dòng hàng - Phase 0 placeholder
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <div className="flex justify-end gap-2">
        <Link to="/goods-receipts">
          <Button variant="outline">Hủy</Button>
        </Link>
        <Button variant="outline">Lưu nháp</Button>
        <Button>{isEdit ? 'Cập nhật' : 'Tạo mới'}</Button>
      </div>
    </div>
  );
};