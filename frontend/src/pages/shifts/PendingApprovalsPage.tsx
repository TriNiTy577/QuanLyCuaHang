import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ArrowLeftIcon, AlertTriangleIcon, CheckCircle2Icon } from 'lucide-react';
import { Link } from 'react-router';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { Badge } from '@/components/ui/Badge';
import { formatCurrency, formatDateTime } from '@/utils/format';
import { useApproveShift, useListShifts } from '@/api/shifts';
import { useState } from 'react';
import { getErrorMessage } from '@/types/api';

export const PendingApprovalsPage = () => {
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const approveShiftMutation = useApproveShift();

  const { data: shifts = [], isLoading } = useListShifts('PENDING_APPROVAL');

  const handleApprove = async (id: number) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await approveShiftMutation.mutateAsync({
        id,
        data: { note: 'Chủ cửa hàng phê duyệt từ danh sách chờ duyệt' },
      });
      setSuccessMsg(`Đã phê duyệt ca #${id} thành công!`);
    } catch (err: any) {
      setErrorMsg(getErrorMessage(err.code) || err.message || 'Không thể phê duyệt ca');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link to="/shifts">
          <Button variant="ghost" size="icon">
            <ArrowLeftIcon className="h-4 w-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-surface-900">Ca làm việc chờ phê duyệt</h1>
          <p className="text-surface-500">Các ca thừa hoặc thiếu trên 50.000 ₫ cần chủ cửa hàng duyệt.</p>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 bg-danger-50 text-danger-700 text-sm rounded-lg border border-danger-200">
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div className="p-4 bg-success-50 text-success-700 text-sm rounded-lg border border-success-200 flex items-center gap-2">
          <CheckCircle2Icon className="h-5 w-5 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertTriangleIcon className="h-5 w-5 text-warning-600" />
            Ca chờ duyệt ({shifts.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>Thu ngân</TableHead>
                <TableHead>Mở ca</TableHead>
                <TableHead>Đóng ca</TableHead>
                <TableHead className="text-right">Dự kiến két</TableHead>
                <TableHead className="text-right">Thực đếm két</TableHead>
                <TableHead>Chênh lệch</TableHead>
                <TableHead className="text-center">Trạng thái</TableHead>
                <TableHead className="text-right">Thao tác</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center text-surface-500 py-8">
                    Đang tải danh sách chờ duyệt...
                  </TableCell>
                </TableRow>
              ) : shifts.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center text-surface-500 py-8">
                    Không có ca nào đang chờ phê duyệt
                  </TableCell>
                </TableRow>
              ) : (
                shifts.map((shift: typeof shifts[0]) => (
                  <TableRow key={shift.id}>
                    <TableCell className="font-medium">#{shift.id}</TableCell>
                    <TableCell>{shift.cashierName}</TableCell>
                    <TableCell>{formatDateTime(shift.openedAt)}</TableCell>
                    <TableCell>{shift.closedAt ? formatDateTime(shift.closedAt) : '—'}</TableCell>
                    <TableCell className="text-right">{formatCurrency(shift.expectedCash)}</TableCell>
                    <TableCell className="text-right font-medium">{shift.countedCash !== undefined && shift.countedCash !== null ? formatCurrency(shift.countedCash) : '—'}</TableCell>
                    <TableCell>
                      {shift.variance !== undefined && shift.variance !== null && (
                        <span className="font-bold text-danger-600">
                          {shift.variance > 0 ? `+${formatCurrency(shift.variance)}` : formatCurrency(shift.variance)}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant="warning" className="whitespace-nowrap">Chờ duyệt</Badge>
                    </TableCell>
                    <TableCell className="text-right flex items-center justify-end gap-2">
                      <Link to={`/shifts/${shift.id}`}>
                        <Button variant="outline" size="sm">
                          Chi tiết
                        </Button>
                      </Link>
                      <Button
                        size="sm"
                        onClick={() => handleApprove(shift.id)}
                        disabled={approveShiftMutation.isPending}
                      >
                        Phê duyệt
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
};
