import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { PlayCircleIcon, AlertCircleIcon, FilterIcon, ChevronDownIcon } from 'lucide-react';
import { Link } from 'react-router';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel } from '@/components/ui/DropdownMenu';
import { formatCurrency, formatDateTime } from '@/utils/format';
import { OpenShiftDialog } from '@/components/features/shifts/OpenShiftDialog';
import { useAuthStore } from '@/stores/authStore';
import { useListShifts } from '@/api/shifts';

export const ShiftsPage = () => {
  const [openDialog, setOpenDialog] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const { user } = useAuthStore();
  const isOwner = user?.roles.includes('OWNER');
  const isCashier = user?.roles.includes('CASHIER');

  const { data: shifts = [], isLoading } = useListShifts(statusFilter || undefined);

  const filteredShifts = shifts.filter((s: typeof shifts[0]) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      s.cashierName.toLowerCase().includes(q) ||
      s.id.toString().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-surface-900">Quản lý ca làm việc</h1>
          <p className="text-surface-500">Theo dõi giờ mở, đóng ca và đối chiếu tiền trong két.</p>
        </div>
        <div className="flex items-center gap-2">
          {isOwner && (
            <Link to="/shifts/pending">
              <Button variant="outline" className="border-warning-300 text-warning-700 hover:bg-warning-50">
                <AlertCircleIcon className="h-4 w-4 mr-2 text-warning-600" />
                Ca chờ duyệt
              </Button>
            </Link>
          )}
          {(isOwner || isCashier) && (
            <Button onClick={() => setOpenDialog(true)}>
              <PlayCircleIcon className="h-4 w-4 mr-2" />
              Mở ca mới
            </Button>
          )}
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <CardTitle>Danh sách ca làm việc</CardTitle>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="h-10 w-[200px] justify-between gap-2">
                  <FilterIcon className="h-4 w-4" />
                  <span>{statusFilter ? (statusFilter === 'OPEN' ? 'Đang mở' : statusFilter === 'CLOSED' ? 'Đã đóng' : 'Chờ duyệt') : 'Tất cả trạng thái'}</span>
                  <ChevronDownIcon className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-[200px]">
                <DropdownMenuLabel className="text-xs font-medium text-surface-900">Lọc trạng thái</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => setStatusFilter('')}>Tất cả trạng thái</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setStatusFilter('OPEN')}>Đang mở</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setStatusFilter('CLOSED')}>Đã đóng</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setStatusFilter('PENDING_APPROVAL')}>Chờ duyệt</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Input
              placeholder="Tìm theo thu ngân..."
              className="w-full sm:w-64"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>Thu ngân</TableHead>
                <TableHead>Mở ca</TableHead>
                <TableHead>Đóng ca</TableHead>
                <TableHead className="text-right">Tiền đầu ca</TableHead>
                <TableHead className="text-right">Doanh thu TM</TableHead>
                <TableHead className="text-right">Thực thu két</TableHead>
                <TableHead>Chênh lệch</TableHead>
                <TableHead className="text-center">Trạng thái</TableHead>
                <TableHead className="text-right">Thao tác</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={10} className="text-center text-surface-500 py-8">
                    Đang tải danh sách ca...
                  </TableCell>
                </TableRow>
              ) : filteredShifts.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="text-center text-surface-500 py-8">
                    Không có ca làm việc nào
                  </TableCell>
                </TableRow>
              ) : (
                filteredShifts.map((shift: typeof filteredShifts[0]) => (
                  <TableRow key={shift.id}>
                    <TableCell className="font-medium">#{shift.id}</TableCell>
                    <TableCell>{shift.cashierName}</TableCell>
                    <TableCell>{formatDateTime(shift.openedAt)}</TableCell>
                    <TableCell>{shift.closedAt ? formatDateTime(shift.closedAt) : '—'}</TableCell>
                    <TableCell className="text-right">{formatCurrency(shift.openingCash)}</TableCell>
                    <TableCell className="text-right font-medium text-success-600">{formatCurrency(shift.cashSales)}</TableCell>
                    <TableCell className="text-right font-medium">
                      {shift.countedCash !== undefined && shift.countedCash !== null
                        ? formatCurrency(shift.countedCash)
                        : '—'}
                    </TableCell>
                    <TableCell>
                      {shift.variance !== undefined && shift.variance !== null ? (
                        <span className={`font-bold ${shift.variance === 0 ? 'text-success-600' : Math.abs(shift.variance) <= (shift.varianceThreshold ?? 50000) ? 'text-warning-600' : 'text-danger-600'}`}>
                          {shift.variance > 0 ? `+${formatCurrency(shift.variance)}` : formatCurrency(shift.variance)}
                        </span>
                      ) : (
                        '—'
                      )}
                    </TableCell>
                    <TableCell className="text-center">
                      {shift.status === 'OPEN' && <Badge variant="success" className="whitespace-nowrap">Đang mở</Badge>}
                      {shift.status === 'CLOSED' && <Badge variant="outline" className="whitespace-nowrap">Đã đóng</Badge>}
                      {shift.status === 'PENDING_APPROVAL' && <Badge variant="warning" className="whitespace-nowrap">Chờ duyệt</Badge>}
                    </TableCell>
                    <TableCell className="text-right">
                      <Link to={`/shifts/${shift.id}`}>
                        <Button variant="outline" size="sm">
                          Chi tiết
                        </Button>
                      </Link>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <OpenShiftDialog open={openDialog} onOpenChange={setOpenDialog} />
    </div>
  );
};
