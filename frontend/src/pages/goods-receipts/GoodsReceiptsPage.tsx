import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { PlusIcon, SearchIcon, RotateCcwIcon, Edit2Icon, EyeIcon, MoreHorizontalIcon } from 'lucide-react';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { useGoodsReceipts, useConfirmGoodsReceipt } from '@/api/goodsReceipts';
import { useAuthStore } from '@/stores/authStore';
import { canWrite } from '@/utils/permissions';
import type { GoodsReceipt, GoodsReceiptStatus } from '@/types/api';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatDateTime } from '@/utils/format';
import { Link } from 'react-router';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/DropdownMenu';

export const GoodsReceiptsPage = () => {
  const { user } = useAuthStore();
  const roles = user?.roles ?? [];
  const isOwnerOrWarehouse = canWrite(roles, 'receipts');
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const { data: receiptsData, isLoading, isError, error, refetch } = useGoodsReceipts(page, pageSize);
  const confirmMutation = useConfirmGoodsReceipt();

  const handleReset = () => {
    setSearchTerm('');
    setPage(1);
    refetch();
  };

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
  };

  const handleConfirm = async (id: number) => {
    if (!window.confirm('Xác nhận phiếu nhập này? Hành động này không thể hoàn tác.')) return;
    try {
      await confirmMutation.mutateAsync(id);
    } catch {
      // Error handled by mutation
    }
  };

  const getStatusBadge = (status: GoodsReceiptStatus) => {
    const variants: Record<GoodsReceiptStatus, 'success' | 'warning' | 'outline'> = {
      DRAFT: 'warning',
      CONFIRMED: 'success',
    };
    const labels: Record<GoodsReceiptStatus, string> = {
      DRAFT: 'Nháp',
      CONFIRMED: 'Đã xác nhận',
    };
    return (
      <Badge variant={variants[status]} className="whitespace-nowrap">
        {labels[status]}
      </Badge>
    );
  };

  // Calculate total lines and total quantity for a receipt
  // For list view: use pre-calculated totals from backend (lineCount, totalQty)
  // For detail view: calculate from lines array
  const getReceiptTotals = (receipt: GoodsReceipt) => {
    // If lineCount/totalQty are available (list view), use them
    if (receipt.lineCount !== undefined && receipt.totalQty !== undefined) {
      const lines = receipt.lines ?? [];
      const totalAmount = lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
      return { totalLines: receipt.lineCount, totalQty: receipt.totalQty, totalAmount };
    }
    // Fallback: calculate from lines (detail view)
    const lines = receipt.lines ?? [];
    const totalLines = lines.length;
    const totalQty = lines.reduce((sum, line) => sum + line.quantity, 0);
    const totalAmount = lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
    return { totalLines, totalQty, totalAmount };
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-surface-900">Quản lý nhập kho</h1>
          <p className="text-surface-500">Danh sách phiếu nhập hàng</p>
        </div>
        {isOwnerOrWarehouse && (
          <Link to="/goods-receipts/create">
            <Button>
              <PlusIcon className="h-4 w-4 mr-2" />
              Tạo phiếu nhập
            </Button>
          </Link>
        )}
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <CardTitle>Danh sách phiếu nhập ({receiptsData?.total || 0})</CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <SearchIcon className="absolute left-2.5 top-2.5 h-4 w-4 text-surface-400" />
                <Input
                  placeholder="Tìm kiếm số chứng từ..."
                  className="w-64 pl-9"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && setPage(1)}
                />
              </div>
              <Button variant="outline" size="icon" onClick={handleReset} title="Làm mới">
                <RotateCcwIcon className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[60px] whitespace-nowrap">STT</TableHead>
                  <TableHead className="min-w-[160px] whitespace-nowrap">Số chứng từ</TableHead>
                  <TableHead className="min-w-[160px] whitespace-nowrap">Ngày nhập</TableHead>
                  <TableHead className="min-w-[140px] whitespace-nowrap">Người tạo</TableHead>
                  <TableHead className="w-[100px] text-right whitespace-nowrap">Tổng dòng</TableHead>
                  <TableHead className="w-[100px] text-right whitespace-nowrap">Tổng SL</TableHead>
                  <TableHead className="w-[130px] whitespace-nowrap">Trạng thái</TableHead>
                  <TableHead className="text-right w-[100px] whitespace-nowrap">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell><Skeleton className="h-4 w-12" /></TableCell>
                      <TableCell><Skeleton className="h-6 w-40" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-36" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-28" /></TableCell>
                      <TableCell className="text-right"><Skeleton className="h-4 w-20 ml-auto" /></TableCell>
                      <TableCell className="text-right"><Skeleton className="h-4 w-20 ml-auto" /></TableCell>
                      <TableCell><Skeleton className="h-5 w-24" /></TableCell>
                      <TableCell><Skeleton className="h-8 w-16 ml-auto" /></TableCell>
                    </TableRow>
                  ))
                ) : isError ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center text-destructive py-8">
                      <div className="space-y-2">
                        <p>Đã có lỗi khi tải dữ liệu.</p>
                        <p className="text-sm font-mono text-surface-600">
                          {(() => {
                            const err = error as {
                              response?: { status?: number; data?: { message?: string; code?: string } };
                              message?: string;
                            };
                            if (err?.response) {
                              return `HTTP ${err.response.status}: ${err.response.data?.message ?? err.response.data?.code ?? 'Unknown error'}`;
                            }
                            return err?.message ?? 'Unknown error';
                          })()}
                        </p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : receiptsData?.data.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center text-surface-500 py-8">
                      Không tìm thấy phiếu nhập nào.
                    </TableCell>
                  </TableRow>
                ) : (
                  receiptsData!.data.map((receipt: GoodsReceipt, index) => {
                    const itemIndex = (page - 1) * pageSize + index + 1;
                    const totals = getReceiptTotals(receipt);
                    return (
                      <TableRow key={receipt.id}>
                        <TableCell className="text-surface-500 font-mono text-sm">{itemIndex}</TableCell>
                        <TableCell className="font-mono text-sm font-medium text-surface-900">
                          {receipt.deliveryNoteNo}
                        </TableCell>
                        <TableCell className="text-sm text-surface-700">
                          {formatDateTime(receipt.receivedAt)}
                        </TableCell>
                        <TableCell className="text-sm text-surface-700">
                          {receipt.createdBy.fullName}
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm text-surface-700">
                          {totals.totalLines}
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm text-surface-700">
                          {totals.totalQty}
                        </TableCell>
                        <TableCell>{getStatusBadge(receipt.status)}</TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8">
                                <MoreHorizontalIcon className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem asChild>
                                <Link to={`/goods-receipts/${receipt.id}`}>
                                  <EyeIcon className="h-4 w-4 mr-2" />
                                  Xem chi tiết
                                </Link>
                              </DropdownMenuItem>
                              {receipt.status === 'DRAFT' && isOwnerOrWarehouse && (
                                <>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem asChild>
                                    <Link to={`/goods-receipts/${receipt.id}/edit`}>
                                      <Edit2Icon className="h-4 w-4 mr-2" />
                                      Chỉnh sửa
                                    </Link>
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    onClick={() => handleConfirm(receipt.id)}
                                    disabled={confirmMutation.isPending}
                                    className="text-primary-600"
                                  >
                                    Xác nhận phiếu nhập
                                  </DropdownMenuItem>
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pagination */}
          {receiptsData && receiptsData.totalPages > 1 && (
            <div className="flex items-center justify-between mt-4 pt-4 border-t">
              <div className="text-sm text-surface-500">
                Trang {receiptsData.page} / {receiptsData.totalPages} — Tổng {receiptsData.total} phiếu nhập
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePageChange(receiptsData.page - 1)}
                  disabled={receiptsData.page === 1}
                >
                  Trước
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePageChange(receiptsData.page + 1)}
                  disabled={receiptsData.page === receiptsData.totalPages}
                >
                  Sau
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};