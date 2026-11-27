import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ArrowLeftIcon, EditIcon } from 'lucide-react';
import { Link } from 'react-router';
import { useParams } from 'react-router';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { Badge } from '@/components/ui/Badge';

export const GoodsReceiptDetailPage = () => {
  const { id } = useParams();

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link to="/goods-receipts">
          <Button variant="ghost" size="icon">
            <ArrowLeftIcon className="h-4 w-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-surface-900">Chi tiết phiếu nhập #{id}</h1>
          <p className="text-surface-500">Thông tin phiếu nhập kho</p>
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Link to={`/goods-receipts/${id}/edit`}>
          <Button variant="outline">
            <EditIcon className="h-4 w-4 mr-2" />
            Chỉnh sửa
          </Button>
        </Link>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Thông tin chung</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          <div className="space-y-1">
            <p className="text-sm text-surface-500">Số chứng từ</p>
            <p className="font-medium">—</p>
          </div>
          <div className="space-y-1">
            <p className="text-sm text-surface-500">Ngày nhập</p>
            <p className="font-medium">—</p>
          </div>
          <div className="space-y-1">
            <p className="text-sm text-surface-500">Trạng thái</p>
            <Badge variant="outline">DRAFT</Badge>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Chi tiết hàng hóa</CardTitle>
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
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell colSpan={6} className="text-center text-surface-500 py-8">
                  Chưa có dữ liệu - Phase 0 placeholder
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
};