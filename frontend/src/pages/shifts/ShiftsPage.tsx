import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { PlusIcon } from 'lucide-react';
import { Link } from 'react-router';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { Input } from '@/components/ui/Input';

export const ShiftsPage = () => {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-surface-900">Quản lý ca làm việc</h1>
          <p className="text-surface-500">Danh sách ca thu ngân</p>
        </div>
        <Link to="/shifts/open">
          <Button>
            <PlusIcon className="h-4 w-4 mr-2" />
            Mở ca mới
          </Button>
        </Link>
      </div>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Danh sách ca</CardTitle>
          <Input placeholder="Tìm kiếm..." className="w-64" />
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>Thu ngân</TableHead>
                <TableHead>Mở ca</TableHead>
                <TableHead>Đóng ca</TableHead>
                <TableHead className="text-right">Tiền mặt dự kiến</TableHead>
                <TableHead className="text-right">Thực thu</TableHead>
                <TableHead>Chênh lệch</TableHead>
                <TableHead>Trạng thái</TableHead>
                <TableHead className="text-right">Thao tác</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell colSpan={9} className="text-center text-surface-500 py-8">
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