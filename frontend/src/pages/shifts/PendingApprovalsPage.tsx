import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';

export const PendingApprovalsPage = () => {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-surface-900">Ca cho duyet</h1>
        <p className="text-surface-500">Danh sach ca co chenh lech {'>'} 50.000 VND can chu cua hang duyet</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Ca can duyet</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>Thu ngan</TableHead>
                <TableHead>Mo ca</TableHead>
                <TableHead>Dong ca</TableHead>
                <TableHead className="text-right">Du kien</TableHead>
                <TableHead className="text-right">Thuc thu</TableHead>
                <TableHead>Chenh lech</TableHead>
                <TableHead>Trang thai</TableHead>
                <TableHead className="text-right">Thao tac</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell colSpan={10} className="text-center text-surface-500 py-8">
                  Chua co ca cho duyet - Phase 0 placeholder
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
};