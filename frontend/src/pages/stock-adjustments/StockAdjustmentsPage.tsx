import { useState } from 'react';
import { PlusIcon, CheckIcon, XIcon } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/Dialog';
import { formatDateTime } from '@/utils/format';
import { useAuthStore } from '@/stores/authStore';
import { useInventory } from '@/api/inventory';
import { useToast } from '@/components/ui/Toast';
import {
  useStockAdjustments,
  useProposeStockAdjustment,
  useApproveStockAdjustment,
  useRejectStockAdjustment,
  type StockAdjustmentItem,
} from '@/api/sprint3to5';

const REASON_LABELS: Record<string, string> = {
  STOCKTAKE: 'Chênh lệch kiểm kê',
  EXPIRED: 'Hủy hàng hết hạn',
  DAMAGED: 'Hàng hỏng / vỡ',
};

export const StockAdjustmentsPage = () => {
  const { user } = useAuthStore();
  const { toast } = useToast();
  const isOwner = !!user?.roles.includes('OWNER');
  const isWarehouse = !!user?.roles.includes('WAREHOUSE');

  const [statusFilter, setStatusFilter] = useState('');
  const { data, isLoading } = useStockAdjustments(statusFilter);
  const { data: invData } = useInventory('', 1, 100);

  const proposeMut = useProposeStockAdjustment();
  const approveMut = useApproveStockAdjustment();
  const rejectMut = useRejectStockAdjustment();

  // Modal đề xuất điều chỉnh (WAREHOUSE)
  const [proposeOpen, setProposeOpen] = useState(false);
  const [selectedSkuId, setSelectedSkuId] = useState<string>('');
  const [selectedBatchId, setSelectedBatchId] = useState<string>('');
  const [qtyDiff, setQtyDiff] = useState<string>('');
  const [reasonType, setReasonType] = useState<'STOCKTAKE' | 'EXPIRED' | 'DAMAGED'>('STOCKTAKE');
  const [reasonNote, setReasonNote] = useState('');

  // Modal duyệt / từ chối (OWNER)
  const [decisionTarget, setDecisionTarget] = useState<{ item: StockAdjustmentItem; mode: 'approve' | 'reject' } | null>(null);
  const [decisionNote, setDecisionNote] = useState('');

  const invItems = invData?.data ?? [];
  const selectedSku = invItems.find((i) => String(i.skuId) === selectedSkuId);
  const items = data?.items ?? [];

  const handlePropose = async (e: React.FormEvent) => {
    e.preventDefault();
    const diffNum = parseInt(qtyDiff, 10);
    if (!selectedBatchId || !diffNum || !reasonNote.trim()) return;
    try {
      await proposeMut.mutateAsync({
        batch_id: Number(selectedBatchId),
        qty_diff: diffNum,
        reason_type: reasonType,
        reason_note: reasonNote.trim(),
      });
      toast({ title: 'Đã gửi đề xuất', description: 'Phiếu điều chỉnh đang chờ Chủ cửa hàng duyệt (tồn chưa thay đổi)', variant: 'success' });
      setProposeOpen(false);
      setSelectedSkuId('');
      setSelectedBatchId('');
      setQtyDiff('');
      setReasonNote('');
    } catch (err: unknown) {
      toast({ title: 'Lỗi', description: err instanceof Error ? err.message : 'Không gửi được đề xuất', variant: 'error' });
    }
  };

  const handleDecision = async () => {
    if (!decisionTarget) return;
    try {
      if (decisionTarget.mode === 'approve') {
        await approveMut.mutateAsync({ id: decisionTarget.item.adjustment_id, decision_note: decisionNote.trim() });
        toast({ title: 'Đã duyệt điều chỉnh', description: 'Tồn kho đã cập nhật và ghi sổ biến động + nhật ký', variant: 'success' });
      } else {
        if (!decisionNote.trim()) return;
        await rejectMut.mutateAsync({ id: decisionTarget.item.adjustment_id, decision_note: decisionNote.trim() });
        toast({ title: 'Đã từ chối phiếu', description: 'Tồn kho giữ nguyên và đã ghi nhật ký', variant: 'success' });
      }
      setDecisionTarget(null);
      setDecisionNote('');
    } catch (err: unknown) {
      toast({ title: 'Lỗi', description: err instanceof Error ? err.message : 'Thao tác thất bại', variant: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-surface-900">Điều chỉnh tồn kho</h1>
          <p className="text-surface-500">
            Số lượng tồn chỉ thay đổi khi chủ cửa hàng duyệt phiếu.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Lọc trạng thái phiếu điều chỉnh"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 rounded-lg border border-surface-300 bg-white px-3 text-sm"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="PENDING">Chờ duyệt</option>
            <option value="APPROVED">Đã duyệt</option>
            <option value="REJECTED">Từ chối</option>
          </select>
          {isWarehouse && (
            <Button onClick={() => setProposeOpen(true)}>
              <PlusIcon className="h-4 w-4 mr-1.5" />
              Đề xuất điều chỉnh
            </Button>
          )}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Danh sách phiếu điều chỉnh ({items.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead>
                <TableHead>Sản phẩm / Đợt hàng</TableHead>
                <TableHead className="text-right">Điều chỉnh</TableHead>
                <TableHead>Loại & Lý do</TableHead>
                <TableHead>Người đề xuất</TableHead>
                <TableHead className="text-center">Trạng thái</TableHead>
                {isOwner && <TableHead className="text-right">Phê duyệt</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={isOwner ? 7 : 6} className="text-center py-8 text-surface-500">Đang tải...</TableCell></TableRow>
              ) : items.length === 0 ? (
                <TableRow><TableCell colSpan={isOwner ? 7 : 6} className="text-center py-8 text-surface-500">Chưa có phiếu điều chỉnh nào.</TableCell></TableRow>
              ) : (
                items.map((adj) => (
                  <TableRow key={adj.adjustment_id}>
                    <TableCell className="font-mono text-xs">#{adj.adjustment_id}</TableCell>
                    <TableCell>
                      <div className="font-medium text-surface-900">{adj.sku_name}</div>
                      <div className="text-xs text-surface-500">
                        Đợt #{adj.batch_id} · HSD: {adj.expiry_date || 'Không HSD'} · Tồn hiện tại: {adj.batch_qty_on_hand} {adj.unit}
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-bold tabular-nums">
                      <span className={adj.qty_diff > 0 ? 'text-success-600' : 'text-danger-600'}>
                        {adj.qty_diff > 0 ? `+${adj.qty_diff}` : adj.qty_diff} {adj.unit}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs">
                      <Badge variant="outline" className="mb-1">{REASON_LABELS[adj.reason_type] || adj.reason_type}</Badge>
                      <p className="text-surface-700">{adj.reason_note}</p>
                    </TableCell>
                    <TableCell className="text-xs text-surface-600">
                      <div>{adj.proposed_by_name}</div>
                      <div className="text-surface-400">{formatDateTime(adj.proposed_at)}</div>
                    </TableCell>
                    <TableCell className="text-center">
                      {adj.status === 'PENDING' && <Badge variant="warning">Chờ duyệt</Badge>}
                      {adj.status === 'APPROVED' && <Badge variant="success">Đã duyệt</Badge>}
                      {adj.status === 'REJECTED' && <Badge variant="danger">Từ chối</Badge>}
                      {adj.decided_by_name && (
                        <div className="text-[11px] text-surface-500 mt-1">
                          {adj.decided_by_name}{adj.decision_note ? `: ${adj.decision_note}` : ''}
                        </div>
                      )}
                    </TableCell>
                    {isOwner && (
                      <TableCell className="text-right space-x-1.5">
                        {adj.status === 'PENDING' && (
                          <>
                            <Button
                              size="sm"
                              onClick={() => {
                                setDecisionTarget({ item: adj, mode: 'approve' });
                                setDecisionNote('');
                              }}
                            >
                              <CheckIcon className="h-3.5 w-3.5 mr-1" /> Duyệt
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-danger-600 border-danger-200 hover:bg-danger-50"
                              onClick={() => {
                                setDecisionTarget({ item: adj, mode: 'reject' });
                                setDecisionNote('');
                              }}
                            >
                              <XIcon className="h-3.5 w-3.5 mr-1" /> Từ chối
                            </Button>
                          </>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Modal Đề xuất điều chỉnh tồn (Kho) */}
      <Dialog open={proposeOpen} onOpenChange={setProposeOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Đề xuất điều chỉnh tồn kho</DialogTitle>
          </DialogHeader>
          <form onSubmit={handlePropose} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Chọn sản phẩm *</Label>
              <select
                value={selectedSkuId}
                onChange={(e) => {
                  setSelectedSkuId(e.target.value);
                  setSelectedBatchId('');
                }}
                required
                className="h-10 w-full rounded-lg border border-surface-300 bg-white px-3 text-sm"
              >
                <option value="">-- Chọn SKU --</option>
                {invItems.filter((i) => i.batches.length > 0).map((i) => (
                  <option key={i.skuId} value={i.skuId}>
                    {i.skuName} ({i.barcode || i.internalCode}) — Khả dụng: {i.availableQty}
                  </option>
                ))}
              </select>
            </div>

            {selectedSku && (
              <div className="space-y-1.5">
                <Label>Chọn đợt hàng *</Label>
                <select
                  value={selectedBatchId}
                  onChange={(e) => setSelectedBatchId(e.target.value)}
                  required
                  className="h-10 w-full rounded-lg border border-surface-300 bg-white px-3 text-sm"
                >
                  <option value="">-- Chọn đợt hàng --</option>
                  {selectedSku.batches.map((b) => (
                    <option key={b.batchId} value={b.batchId}>
                      Đợt #{b.batchId} · HSD: {b.expiryDate || 'Không HSD'} · Tồn hiện tại: {b.qtyOnHand} {selectedSku.unit}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Loại lý do *</Label>
                <select
                  value={reasonType}
                  onChange={(e) => setReasonType(e.target.value as 'STOCKTAKE' | 'EXPIRED' | 'DAMAGED')}
                  className="h-10 w-full rounded-lg border border-surface-300 bg-white px-3 text-sm"
                >
                  <option value="STOCKTAKE">Chênh lệch kiểm kê</option>
                  <option value="EXPIRED">Hủy hàng hết hạn</option>
                  <option value="DAMAGED">Hàng hỏng / vỡ</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Số lượng điều chỉnh (+ hoặc −) *</Label>
                <Input
                  type="number"
                  value={qtyDiff}
                  onChange={(e) => setQtyDiff(e.target.value)}
                  placeholder="VD: -5 hoặc +3"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Lý do chi tiết *</Label>
              <Input
                value={reasonNote}
                onChange={(e) => setReasonNote(e.target.value)}
                placeholder="VD: Hủy 10 lốc sữa chua hết hạn ngày 02/12"
                required
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setProposeOpen(false)}>Hủy</Button>
              <Button type="submit" disabled={proposeMut.isPending}>
                {proposeMut.isPending ? 'Đang gửi...' : 'Gửi đề xuất duyệt'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Duyệt / Từ chối (Chủ) */}
      <Dialog open={!!decisionTarget} onOpenChange={(o) => !o && setDecisionTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {decisionTarget?.mode === 'approve'
                ? `Duyệt phiếu điều chỉnh #${decisionTarget.item.adjustment_id}`
                : `Từ chối phiếu điều chỉnh #${decisionTarget?.item.adjustment_id}`}
            </DialogTitle>
          </DialogHeader>
          {decisionTarget && (
            <div className="space-y-4">
              <div className="rounded-lg bg-surface-50 p-3 text-sm space-y-1">
                <p>Sản phẩm: <strong>{decisionTarget.item.sku_name}</strong></p>
                <p>
                  Thay đổi tồn: <strong className={decisionTarget.item.qty_diff > 0 ? 'text-success-600' : 'text-danger-600'}>
                    {decisionTarget.item.qty_diff > 0 ? `+${decisionTarget.item.qty_diff}` : decisionTarget.item.qty_diff} {decisionTarget.item.unit}
                  </strong>
                </p>
                <p>Lý do của kho: {decisionTarget.item.reason_note}</p>
              </div>
              <div className="space-y-1.5">
                <Label>
                  Ghi chú quyết định {decisionTarget.mode === 'reject' ? '*' : '(tùy chọn)'}
                </Label>
                <Input
                  value={decisionNote}
                  onChange={(e) => setDecisionNote(e.target.value)}
                  placeholder={decisionTarget.mode === 'approve' ? 'VD: Đã kiểm tra thực tế và đồng ý' : 'Nhập lý do từ chối...'}
                  autoFocus
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDecisionTarget(null)}>Hủy</Button>
            <Button
              variant={decisionTarget?.mode === 'reject' ? 'destructive' : 'default'}
              disabled={(decisionTarget?.mode === 'reject' && !decisionNote.trim()) || approveMut.isPending || rejectMut.isPending}
              onClick={handleDecision}
            >
              {decisionTarget?.mode === 'approve' ? 'Xác nhận duyệt & cập nhật tồn' : 'Xác nhận từ chối'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
