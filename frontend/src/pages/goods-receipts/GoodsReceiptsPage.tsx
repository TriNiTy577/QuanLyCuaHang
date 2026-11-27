import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { PlusIcon } from 'lucide-react';
import { Link } from 'react-router';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { Input } from '@/components/ui/Input';

export const GoodsReceiptsPage = () => {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-surface-900">Quản lý nhập kho</h1>
          <p className="text-surface-500">Danh sách phiếu nhập hàng</p>
        </div>
        <Link to="/goods-receipts/create">
          <Button>
            <PlusIcon className="h-4 w-4 mr-2" />
            Tạo phiếu nhập
          </Button>
        </Link>
      </div>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Danh sách phiếu nhập</CardTitle>
          <Input placeholder="Tìm kiếm..." className="w-64" />
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Số chứng từ</TableHead>
                <TableHead>Ngày nhập</TableHead>
                <TableHead>Người tạo</TableHead>
                <TableHead>Trạng thái</TableHead>
                <TableHead className="text-right">Thao tác</TableHead>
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
    </div>
  );
};