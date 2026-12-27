import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ArrowLeftIcon, AlertTriangleIcon, CheckCircle2Icon } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { formatCurrency, formatDateTime } from '@/utils/format';
import { useQuery } from '@tanstack/react-query';
import apiClient from '@/api/client';
import { transformBackendShift } from '@/api/transformers';
import { useCloseShift, useApproveShift } from '@/api/shifts';
import { useAuthStore } from '@/stores/authStore';
import { getErrorMessage } from '@/types/api';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/Dialog';
import type { PaymentMethod, OrderStatus } from '@/types/enums';

// Vietnamese localization helpers
const formatPaymentMethod = (method: PaymentMethod): string => {
  switch (method) {
    case 'CASH': return 'Tiền mặt';
    case 'QR': return 'Chuyển khoản QR';
    default: return method;
  }
};

const formatOrderStatus = (status: OrderStatus): string => {
  switch (status) {
    case 'DRAFT': return 'Giỏ nháp';
    case 'AWAITING_QR': return 'Chờ chuyển khoản';
    case 'PENDING_REVIEW': return 'Chờ đối chiếu';
    case 'OPEN': return 'Đang xử lý';
    case 'PAID': return 'Đã thanh toán';
    case 'CANCELLED': return 'Đã hủy';
    default: return status;
  }
};

const getOrderStatusBadgeVariant = (status: OrderStatus): 'success' | 'warning' | 'danger' | 'outline' => {
  switch (status) {
    case 'PAID': return 'success';
    case 'CANCELLED': return 'danger';
    case 'AWAITING_QR':
    case 'PENDING_REVIEW':
    case 'OPEN': return 'warning';
    default: return 'outline';
  }
};

export const ShiftDetailPage = () => {
  const { id } = useParams();
  const { user } = useAuthStore();
  const [countedCash, setCountedCash] = useState<string>('');
  const [approvalNote, setApprovalNote] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isConfirmDialogOpen, setIsConfirmDialogOpen] = useState(false);
  const [pendingCountedCash, setPendingCountedCash] = useState<number | null>(null);

  const closeShiftMutation = useCloseShift();
  const approveShiftMutation = useApproveShift();

  // Safe parse shift ID
  const shiftId = id ? Number(id) : NaN;

  // Fetch shift detail
  const { data: shift, isLoading, refetch, error } = useQuery({
    queryKey: ['shift', id],
    queryFn: async () => {
      const response = await apiClient.get(`/shifts/${id}`);
      // Backend returns shift directly (not wrapped in data.items)
      const raw = response.data?.data ?? response.data;
      return transformBackendShift(raw);
    },
    staleTime: 0,
    enabled: !!id && !isNaN(shiftId),
  });

  // Fetch orders in this shift
  const { data: orders = [] } = useQuery({
    queryKey: ['shift-orders', id],
    queryFn: async () => {
      const { data } = await apiClient.get('/orders', { params: { shift_id: id } });
      return data.items || data.data || [];
    },
    staleTime: 0,
    enabled: !!id && !isNaN(shiftId),
  });

  const handleCloseShift = () => {
    if (!id || countedCash === '') return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const cashNum = parseInt(countedCash, 10);
    if (isNaN(cashNum) || cashNum < 0) {
      setErrorMsg('Vui lòng nhập số tiền thực đếm hợp lệ (>= 0)');
      return;
    }

    // Store the pending counted cash and show confirm dialog
    setPendingCountedCash(cashNum);
    setIsConfirmDialogOpen(true);
  };

  const handleConfirmCloseShift = async () => {
    if (!id || pendingCountedCash === null) return;
    setIsConfirmDialogOpen(false);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const updated = await closeShiftMutation.mutateAsync({
        id: Number(id),
        data: { counted_cash: pendingCountedCash },
      });
      refetch();
      setPendingCountedCash(null);
      if (updated.status === 'CLOSED') {
        setSuccessMsg('Đóng ca thành công! Chênh lệch quỹ trong ngưỡng cho phép.');
      } else {
        setSuccessMsg('Đã đóng ca nhưng chênh lệch quỹ vượt ngưỡng 50.000 ₫, chuyển trạng thái Chờ duyệt.');
      }
    } catch (err: any) {
      setPendingCountedCash(null);
      setErrorMsg(getErrorMessage(err.code) || err.message || 'Không thể đóng ca');
    }
  };

  const handleApprove = async () => {
    if (!id) return;
    setErrorMsg(null);
    try {
      await approveShiftMutation.mutateAsync({
        id: Number(id),
        data: { note: approvalNote },
      });
      refetch();
      setSuccessMsg('Đã phê duyệt ca làm việc thành công!');
    } catch (err: any) {
      setErrorMsg(getErrorMessage(err.code) || err.message || 'Không thể phê duyệt ca');
    }
  };

  if (isLoading) {
    return <div className="p-8 text-center text-surface-500">Đang tải thông tin ca...</div>;
  }

  if (error || !shift) {
    // Extract HTTP status code from error if available (enhanced error from axios interceptor)
    const axiosError = error as Error & { response?: { status: number; data: { message: string } } };
    const httpStatus = axiosError?.response?.status;
    const errorDetail = axiosError?.response?.data?.message || axiosError?.message || 'Không tìm thấy ca làm việc';
    return (
      <div className="p-8">
        <Card className="max-w-md mx-auto">
          <CardContent className="py-8 text-center space-y-4">
            <AlertTriangleIcon className="h-12 w-12 text-danger-500 mx-auto" />
            <h3 className="text-lg font-semibold text-surface-900">Không tìm thấy ca làm việc</h3>
            {httpStatus && (
              <p className="text-sm font-mono text-danger-600 bg-danger-50 px-3 py-1 rounded">
                HTTP {httpStatus}: {errorDetail}
              </p>
            )}
            {!httpStatus && (
              <p className="text-surface-500">Ca làm việc với ID {id} không tồn tại hoặc đã bị xóa.</p>
            )}
            <Link to="/shifts">
              <Button variant="outline">
                <ArrowLeftIcon className="h-4 w-4 mr-2" />
                Quay lại danh sách ca
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const isOwner = user?.roles.includes('OWNER');
  const threshold = shift.varianceThreshold ?? 50000;
  const expectedCash = shift.expectedCash ?? (shift.openingCash + shift.cashSales);
  const countedNum = countedCash !== '' ? parseInt(countedCash, 10) : NaN;
  const previewVariance = !isNaN(countedNum) ? countedNum - expectedCash : null;

  
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link to="/shifts">
          <Button variant="ghost" size="icon">
            <ArrowLeftIcon className="h-4 w-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-surface-900">Chi tiết ca #{shift.id}</h1>
          <p className="text-surface-500">Thông tin đối soát tiền mặt & doanh thu</p>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 bg-danger-50 text-danger-700 text-sm rounded-lg border border-danger-200 flex items-center gap-2">
          <AlertTriangleIcon className="h-5 w-5 shrink-0" />
          <span>{errorMsg}</span>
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
          <CardTitle>Thông tin ca làm việc</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-4">
          <div className="space-y-1">
            <p className="text-sm text-surface-500">Thu ngân</p>
            <p className="font-medium text-surface-900">{shift.cashierName}</p>
          </div>
          <div className="space-y-1">
            <p className="text-sm text-surface-500">Mở ca lúc</p>
            <p className="font-medium text-surface-900">{formatDateTime(shift.openedAt)}</p>
          </div>
          <div className="space-y-1">
            <p className="text-sm text-surface-500">Đóng ca lúc</p>
            <p className="font-medium text-surface-900">{shift.closedAt ? formatDateTime(shift.closedAt) : 'Chưa đóng'}</p>
          </div>
          <div className="space-y-1">
            <p className="text-sm text-surface-500">Trạng thái</p>
            <div>
              {shift.status === 'OPEN' && <Badge variant="success" className="whitespace-nowrap">Đang mở</Badge>}
              {shift.status === 'CLOSED' && <Badge variant="outline" className="whitespace-nowrap">Đã đóng</Badge>}
              {shift.status === 'PENDING_APPROVAL' && <Badge variant="warning" className="whitespace-nowrap">Chờ duyệt (Lệch quỹ)</Badge>}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-3">
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle>Đối soát tiền mặt & Doanh thu</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1 p-4 bg-surface-50 rounded-lg">
                <p className="text-sm text-surface-500">Tiền mặt đầu ca</p>
                <p className="text-xl font-bold text-surface-900">{formatCurrency(shift.openingCash)}</p>
              </div>
              <div className="space-y-1 p-4 bg-surface-50 rounded-lg">
                <p className="text-sm text-surface-500">Doanh thu tiền mặt</p>
                <p className="text-xl font-bold text-success-600">{formatCurrency(shift.cashSales)}</p>
              </div>
              <div className="space-y-1 p-4 bg-surface-50 rounded-lg">
                <p className="text-sm text-surface-500">Doanh thu QR (Ngoài két)</p>
                <p className="text-xl font-bold text-blue-600">{formatCurrency(shift.qrSales)}</p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 p-4 bg-primary-50 rounded-lg border border-primary-100">
              <div className="space-y-1">
                <p className="text-sm text-primary-800 font-medium">Tiền mặt dự kiến trong két</p>
                <p className="text-2xl font-bold text-primary-700">{formatCurrency(expectedCash)}</p>
                <p className="text-xs text-primary-600">= Đầu ca ({formatCurrency(shift.openingCash)}) + TM thu ({formatCurrency(shift.cashSales)})</p>
              </div>
              <div className="space-y-1">
                <p className="text-sm text-primary-800 font-medium">Thực tế trong két đếm được</p>
                <p className="text-2xl font-bold text-surface-900">
                  {shift.countedCash !== undefined && shift.countedCash !== null
                    ? formatCurrency(shift.countedCash)
                    : countedCash !== ''
                    ? formatCurrency(Number(countedCash))
                    : '—'}
                </p>
                {shift.variance !== undefined && shift.variance !== null && (
                  <p className={`text-xs font-semibold ${shift.variance === 0 ? 'text-success-600' : Math.abs(shift.variance) <= threshold ? 'text-warning-600' : 'text-danger-600'}`}>
                    Chênh lệch: {shift.variance > 0 ? `+${formatCurrency(shift.variance)}` : formatCurrency(shift.variance)}
                  </p>
                )}
              </div>
            </div>

            {shift.status === 'OPEN' && shift.cashierId === user?.id && (
              <div className="space-y-4 pt-4 border-t border-surface-200">
                <div className="space-y-2">
                  <Label htmlFor="countedCash">Nhập số tiền thực tế trong két đếm được *</Label>
                  <Input
                    id="countedCash"
                    type="number"
                    placeholder="Nhập tổng tiền mặt thực tế"
                    value={countedCash}
                    onChange={(e) => setCountedCash(e.target.value)}
                  />
                  <p className="text-xs text-surface-500">
                    Ngưỡng chênh lệch tự động duyệt: ±{formatCurrency(threshold)}. Nếu vượt quá, ca sẽ chuyển sang trạng thái chờ Chủ cửa hàng duyệt.
                  </p>
                </div>

                {previewVariance !== null && (
                  <div className={`p-3 rounded-md text-sm ${Math.abs(previewVariance) <= threshold ? 'bg-success-50 text-success-700' : 'bg-warning-50 text-warning-800'}`}>
                    Chênh lệch tạm tính: <strong>{previewVariance > 0 ? `+${formatCurrency(previewVariance)}` : formatCurrency(previewVariance)}</strong>
                    {Math.abs(previewVariance) <= threshold ? ' (Trong ngưỡng cho phép, ca sẽ đóng ngay)' : ' (Vượt ngưỡng, cần chủ cửa hàng duyệt)'}
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <Button
                    onClick={handleCloseShift}
                    disabled={countedCash === '' || closeShiftMutation.isPending}
                  >
                    {closeShiftMutation.isPending ? 'Đang đóng ca...' : 'Xác nhận Đóng ca'}
                  </Button>
                </div>
              </div>
            )}

            {/* Confirm Dialog for Closing Shift */}
            <Dialog open={isConfirmDialogOpen} onOpenChange={setIsConfirmDialogOpen}>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>Xác nhận Đóng ca</DialogTitle>
                  <DialogDescription>
                    Vui lòng kiểm tra lại thông tin đối soát trước khi đóng ca.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1 p-4 bg-surface-50 rounded-lg">
                      <p className="text-sm text-surface-500">Tiền mặt đầu ca</p>
                      <p className="text-lg font-bold text-surface-900">{formatCurrency(shift.openingCash)}</p>
                    </div>
                    <div className="space-y-1 p-4 bg-surface-50 rounded-lg">
                      <p className="text-sm text-surface-500">Doanh thu tiền mặt</p>
                      <p className="text-lg font-bold text-success-600">{formatCurrency(shift.cashSales)}</p>
                    </div>
                    <div className="space-y-1 p-4 bg-primary-50 rounded-lg sm:col-span-2">
                      <p className="text-sm text-primary-800 font-medium">Tiền mặt dự kiến trong két</p>
                      <p className="text-2xl font-bold text-primary-700">{formatCurrency(expectedCash)}</p>
                    </div>
                    <div className="space-y-1 p-4 bg-warning-50 rounded-lg sm:col-span-2">
                      <p className="text-sm text-warning-800 font-medium">Thực tế trong két đếm được</p>
                      <p className="text-2xl font-bold text-warning-700">{pendingCountedCash !== null ? formatCurrency(pendingCountedCash) : '—'}</p>
                    </div>
                    <div className={`space-y-1 p-4 rounded-lg sm:col-span-2 ${previewVariance !== null && Math.abs(previewVariance) > threshold ? 'bg-danger-50' : 'bg-success-50'}`}>
                      <p className="text-sm font-medium text-surface-700">Chênh lệch (Thực tế - Dự kiến)</p>
                      <p className={`text-2xl font-bold ${previewVariance !== null
                           ? (Math.abs(previewVariance) > threshold ? 'text-danger-600' : 'text-success-600')
                           : 'text-surface-900'}`}>
                        {previewVariance !== null
                          ? (previewVariance > 0 ? `+${formatCurrency(previewVariance)}` : formatCurrency(previewVariance))
                          : '—'}
                      </p>
                      <p className={`text-xs mt-1 ${previewVariance !== null && Math.abs(previewVariance) > threshold ? 'text-danger-600' : 'text-success-600'}`}>
                        {previewVariance !== null && Math.abs(previewVariance) > threshold
                          ? `Vượt ngưỡng cho phép (±${formatCurrency(threshold)}). Ca sẽ chuyển sang trạng thái "Chờ duyệt".`
                          : 'Trong ngưỡng cho phép. Ca sẽ được đóng ngay lập tức.'}
                      </p>
                    </div>
                  </div>
                </div>
                <DialogFooter className="flex justify-end gap-2">
                  <Button variant="outline" onClick={() => setIsConfirmDialogOpen(false)}>
                    Hủy
                  </Button>
                  <Button onClick={handleConfirmCloseShift} disabled={closeShiftMutation.isPending}>
                    {closeShiftMutation.isPending ? 'Đang đóng ca...' : 'Xác nhận Đóng ca'}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            {shift.status === 'PENDING_APPROVAL' && isOwner && (
              <div className="space-y-4 pt-4 border-t border-surface-200 bg-warning-50 p-4 rounded-lg">
                <h3 className="font-semibold text-warning-900 flex items-center gap-2">
                  <AlertTriangleIcon className="h-5 w-5 text-warning-600" />
                  Ca làm việc có chênh lệch vượt ngưỡng cần Chủ cửa hàng phê duyệt
                </h3>
                <div className="space-y-2">
                  <Label htmlFor="approvalNote">Ghi chú duyệt ca (tùy chọn)</Label>
                  <Input
                    id="approvalNote"
                    placeholder="Nhập ghi chú xử lý chênh lệch quỹ..."
                    value={approvalNote}
                    onChange={(e) => setApprovalNote(e.target.value)}
                  />
                </div>
                <div className="flex justify-end">
                  <Button onClick={handleApprove} disabled={approveShiftMutation.isPending}>
                    {approveShiftMutation.isPending ? 'Đang duyệt...' : 'Phê duyệt & Đóng ca'}
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Tóm tắt ca</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="flex justify-between py-2 border-b border-surface-100">
              <span className="text-surface-500">Tổng số đơn bán</span>
              <span className="font-medium">{orders.length} đơn</span>
            </div>
            <div className="flex justify-between py-2 border-b border-surface-100">
              <span className="text-surface-500">Tiền mặt thu</span>
              <span className="font-medium text-success-600">{formatCurrency(shift.cashSales)}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-surface-100">
              <span className="text-surface-500">Tiền QR thu</span>
              <span className="font-medium text-blue-600">{formatCurrency(shift.qrSales)}</span>
            </div>
            {shift.countedCash !== undefined && shift.countedCash !== null && (
              <div className="flex justify-between py-2 border-b border-surface-100">
                <span className="text-surface-500">Thực đếm két</span>
                <span className="font-medium">{formatCurrency(shift.countedCash)}</span>
              </div>
            )}
            {shift.variance !== undefined && shift.variance !== null && (
              <div className="flex justify-between py-2 border-b border-surface-100">
                <span className="text-surface-500">Chênh lệch két</span>
                <span className={`font-bold ${shift.variance === 0 ? 'text-success-600' : Math.abs(shift.variance) <= threshold ? 'text-warning-600' : 'text-danger-600'}`}>
                  {shift.variance > 0 ? `+${formatCurrency(shift.variance)}` : formatCurrency(shift.variance)}
                </span>
              </div>
            )}
            {shift.approvedByName && (
              <div className="pt-2">
                <p className="text-xs text-surface-500">Được duyệt bởi: <strong className="text-surface-800">{shift.approvedByName}</strong></p>
                {shift.approvalNote && <p className="text-xs text-surface-600 mt-1 italic">"{shift.approvalNote}"</p>}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Danh sách đơn hàng trong ca</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Mã đơn</TableHead>
                <TableHead>Thời gian</TableHead>
                <TableHead className="text-right">Tổng tiền</TableHead>
                <TableHead>Hình thức thanh toán</TableHead>
                <TableHead>Trạng thái</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-surface-500 py-8">
                    Không có đơn hàng nào trong ca này
                  </TableCell>
                </TableRow>
              ) : (
                orders.map((order: any) => {
                  const paymentMethod = (order.payment_method ?? order.payments?.[0]?.method) as PaymentMethod | undefined;
                  const orderStatus = order.status as OrderStatus;
                  return (
                    <TableRow key={order.order_id ?? order.id ?? order.orderId}>
                      <TableCell className="font-medium">
                        <Link to={`/pos/order/${order.order_id ?? order.id ?? order.orderId}`} className="text-primary-600 hover:underline">
                          {order.refCode || order.ref_code}
                        </Link>
                      </TableCell>
                      <TableCell>{formatDateTime(order.createdAt || order.created_at)}</TableCell>
                      <TableCell className="text-right font-medium">{formatCurrency(order.total_amount ?? order.total)}</TableCell>
                      <TableCell>
                        {paymentMethod ? formatPaymentMethod(paymentMethod) : '—'}
                      </TableCell>
                      <TableCell>
                        <Badge variant={getOrderStatusBadgeVariant(orderStatus)} className="whitespace-nowrap">
                          {formatOrderStatus(orderStatus)}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
};
