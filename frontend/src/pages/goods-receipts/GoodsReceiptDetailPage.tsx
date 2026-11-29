import { useParams, useNavigate } from 'react-router';
import { useState } from 'react';
import { ArrowLeftIcon, Edit2Icon, CheckCircleIcon, AlertCircleIcon } from 'lucide-react';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { useToast } from '@/components/ui/Toast';
import { useGoodsReceipt, useConfirmGoodsReceipt } from '@/api/goodsReceipts';
import { useAuthStore } from '@/stores/authStore';
import { canWrite } from '@/utils/permissions';
import { formatCurrency, formatDateTime } from '@/utils/format';
import { Link } from 'react-router';
import type { GoodsReceiptStatus } from '@/types/api';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

export const GoodsReceiptDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const receiptId = id ? Number(id) : NaN;
  const { user } = useAuthStore();
  const roles = user?.roles ?? [];
  const isOwnerOrWarehouse = canWrite(roles, 'receipts');
  const { toast } = useToast();

  const { data: receipt, isLoading, isError, error } = useGoodsReceipt(receiptId);
  const confirmMutation = useConfirmGoodsReceipt();

  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);

  const getStatusBadge = (status: GoodsReceiptStatus) => {
    const variants: Record<GoodsReceiptStatus, 'success' | 'warning' | 'outline'> = {
      DRAFT: 'warning',
      CONFIRMED: 'success',
    };
    const labels: Record<GoodsReceiptStatus, string> = {
      DRAFT: 'Nháp',
      CONFIRMED: 'Đã xác nhận',
    };
    const icons: Record<GoodsReceiptStatus, React.ReactNode> = {
      DRAFT: <AlertCircleIcon className="h-3 w-3 mr-1" />,
      CONFIRMED: <CheckCircleIcon className="h-3 w-3 mr-1" />,
    };
    return (
      <Badge variant={variants[status]} className="whitespace-nowrap">
        {icons[status]}
        {labels[status]}
      </Badge>
    );
  };

  const handleConfirmClick = () => {
    setConfirmDialogOpen(true);
  };

  const handleConfirm = async () => {
    try {
      await confirmMutation.mutateAsync(receiptId);
      toast({ title: 'Thành công', description: 'Đã xác nhận phiếu nhập', variant: 'success' });
      setConfirmDialogOpen(false);
    } catch (err: unknown) {
      const apiError = err as {
        response?: { data?: { message?: string; code?: string } };
        message?: string;
      };
      const errorMessage = apiError.response?.data?.message ?? apiError.response?.data?.code ?? apiError.message ?? 'Xác nhận thất bại';
      toast({ title: 'Lỗi', description: errorMessage, variant: 'error' });
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Card>
          <CardContent className="space-y-4 p-6">
            <div className="h-8 w-48 bg-surface-200 animate-pulse rounded" />
            <div className="h-4 w-64 bg-surface-200 animate-pulse rounded" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isError || !receipt) {
    const err = error as {
      response?: { status?: number; data?: { message?: string; code?: string } };
      message?: string;
    };
    const httpStatus = err?.response?.status;
    const errorMessage = err?.response?.data?.message ?? err?.response?.data?.code ?? err?.message;
    return (
      <div className="space-y-6">
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-destructive">Không tìm thấy phiếu nhập hoặc đã có lỗi xảy ra.</p>
            {httpStatus && <p className="text-sm font-mono text-surface-600 mt-2">HTTP {httpStatus}{errorMessage ? `: ${errorMessage}` : ''}</p>}
            <Button variant="outline" onClick={() => navigate('/goods-receipts')} className="mt-4">
              <ArrowLeftIcon className="h-4 w-4 mr-2" />
              Quay lại danh sách
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Link to="/goods-receipts">
            <Button variant="ghost" size="icon">
              <ArrowLeftIcon className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-surface-900 flex items-center gap-2">
              Phiếu nhập: {receipt.deliveryNoteNo}
              <span>{getStatusBadge(receipt.status)}</span>
            </h1>
            <p className="text-surface-500">Chi tiết phiếu nhập kho</p>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Info Card */}
          <Card className="lg:col-span-1">
            <CardHeader>
              <CardTitle>Thông tin chung</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <dl className="space-y-3">
                <div>
                  <dt className="text-sm text-surface-500">Số chứng từ</dt>
                  <dd className="font-mono text-lg font-medium text-surface-900">{receipt.deliveryNoteNo}</dd>
                </div>
                <div>
                  <dt className="text-sm text-surface-500">Ngày nhập</dt>
                  <dd className="text-surface-700">{formatDateTime(receipt.receivedAt)}</dd>
                </div>
                <div>
                  <dt className="text-sm text-surface-500">Người tạo</dt>
                  <dd className="text-surface-700">{receipt.createdBy.fullName || '—'}</dd>
                </div>
                <div>
                  <dt className="text-sm text-surface-500">Trạng thái</dt>
                  <dd>{getStatusBadge(receipt.status)}</dd>
                </div>
                <div>
                  <dt className="text-sm text-surface-500">Tạo lúc</dt>
                  <dd className="text-surface-700">{formatDateTime(receipt.createdAt)}</dd>
                </div>
                {receipt.confirmedAt && (
                  <div>
                    <dt className="text-sm text-surface-500">Xác nhận lúc</dt>
                    <dd className="text-surface-700">{formatDateTime(receipt.confirmedAt)}</dd>
                  </div>
                )}
              </dl>

              <div className="pt-4 border-t">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-surface-500">Tổng số dòng</span>
                  <span className="font-semibold text-surface-900">{receipt.lines?.length ?? 0}</span>
                </div>
                <div className="flex items-center justify-between mt-2">
                  <span className="text-sm text-surface-500">Tổng thành tiền</span>
                  <span className="font-bold text-xl text-primary-600">
                    {formatCurrency((receipt.lines ?? []).reduce((sum, line) => sum + line.quantity * (Number(line.unitPrice) || 0), 0))}
                  </span>
                </div>
              </div>

              {receipt.status === 'DRAFT' && isOwnerOrWarehouse && (
                <div className="flex gap-2 pt-4 border-t">
                  <Link to={`/goods-receipts/${receipt.id}/edit`}>
                    <Button variant="outline" className="flex-1">
                      <Edit2Icon className="h-4 w-4 mr-2" />
                      Chỉnh sửa
                    </Button>
                  </Link>
                  <Button
                    className="flex-1"
                    onClick={handleConfirmClick}
                    disabled={confirmMutation.isPending}
                    loading={confirmMutation.isPending}
                  >
                    <CheckCircleIcon className="h-4 w-4 mr-2" />
                    Xác nhận
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Lines Card */}
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Chi tiết hàng nhập ({(receipt.lines?.length ?? 0)} dòng)</CardTitle>
            </CardHeader>
            <CardContent>
              {(receipt.lines?.length ?? 0) === 0 ? (
                <p className="text-center text-surface-500 py-8">Không có dòng hàng nào.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="min-w-[200px]">Sản phẩm</TableHead>
                      <TableHead className="min-w-[120px]">Mã vạch / Mã nội bộ</TableHead>
                      <TableHead className="w-[100px] text-right">Số lượng</TableHead>
                      <TableHead className="w-[130px] text-right">Đơn giá</TableHead>
                      <TableHead className="w-[130px]">Hết hạn (FEFO)</TableHead>
                      <TableHead className="w-[130px] text-right">Thành tiền</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(receipt.lines ?? []).map((line) => (
                      <TableRow key={line.id}>
                        <TableCell className="font-medium text-surface-900">{line.skuName}</TableCell>
                        <TableCell className="text-sm font-mono text-surface-600">
                          <div>{line.skuBarcode}</div>
                        </TableCell>
                        <TableCell className="text-right">{line.quantity}</TableCell>
                        <TableCell className="text-right">{formatCurrency(Number(line.unitPrice) || 0)}</TableCell>
                        <TableCell>
                          {line.expiryDate ? (() => {
                            const expiryTime = new Date(line.expiryDate + 'T00:00:00').getTime();
                            const now = Date.now();
                            return (
                              <Badge
                                variant="outline"
                                className={
                                  expiryTime < now
                                    ? 'border-destructive bg-destructive/10 text-destructive'
                                    : 'border-amber-300 bg-amber-50 text-amber-700'
                                }
                              >
                                {line.expiryDate}
                              </Badge>
                            );
                          })() : (
                            <span className="text-surface-400">Không áp dụng</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-medium text-surface-700">
                          {formatCurrency(line.quantity * (Number(line.unitPrice) || 0))}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDialogOpen}
        onOpenChange={setConfirmDialogOpen}
        title="Xác nhận phiếu nhập"
        description="Bạn có chắc chắn muốn xác nhận phiếu nhập này? Hành động này không thể hoàn tác."
        confirmText="Xác nhận"
        cancelText="Hủy"
        variant="destructive"
        onConfirm={handleConfirm}
        isLoading={confirmMutation.isPending}
      />
    </>
  );
};