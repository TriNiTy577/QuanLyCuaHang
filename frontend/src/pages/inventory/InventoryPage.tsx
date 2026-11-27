import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';

export const InventoryPage = () => {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-surface-900">Kiểm kho & Tồn kho</h1>
        <p className="text-surface-500">Theo dõi số lượng tồn kho theo lô (FEFO)</p>
      </div>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Danh sách tồn kho</CardTitle>
          <Input placeholder="Tìm kiếm mã, tên sản phẩm..." className="w-64" />
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Mã</TableHead>
                <TableHead>Mã vạch</TableHead>
                <TableHead>Tên sản phẩm</TableHead>
                <TableHead>ĐVT</TableHead>
                <TableHead className="text-right">Tổng tồn</TableHead>
                <TableHead className="text-right">Có sẵn</TableHead>
                <TableHead>Chi tiết lô</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell colSpan={7} className="text-center text-surface-500 py-8">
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