import { HistoryIcon } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/Dialog';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { Badge } from '@/components/ui/Badge';
import { formatDateTime } from '@/utils/format';
import { useStockMovements } from '@/api/sprint3to5';

interface StockMovementsModalProps {
  skuId: number | null;
  onClose: () => void;
}

export const StockMovementsModal = ({ skuId, onClose }: StockMovementsModalProps) => {
  const { data, isLoading } = useStockMovements(skuId);

  return (
    <Dialog open={!!skuId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <HistoryIcon className="h-5 w-5 text-primary-600" />
            Lịch sử biến động tồn kho (US-17)
          </DialogTitle>
        </DialogHeader>

        {isLoading ? (
          <div className="py-8 text-center text-sm text-surface-500">Đang tải lịch sử biến động...</div>
        ) : data ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-50 p-3 text-sm">
              <div>
                <p className="font-semibold text-surface-900">{data.sku.sku_name}</p>
                <p className="font-mono text-xs text-surface-500">{data.sku.barcode || data.sku.internal_code}</p>
              </div>
              <div className="flex gap-4 tabular-nums">
                <div>Tồn thực tế: <strong className="text-primary-600">{data.current_total_on_hand} {data.sku.unit}</strong></div>
                <div>Tổng biến động: <strong className="text-success-700">{data.sum_of_movements} {data.sku.unit}</strong></div>
              </div>
            </div>

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Thời điểm</TableHead>
                  <TableHead>Loại</TableHead>
                  <TableHead>Đợt / HSD</TableHead>
                  <TableHead className="text-right">Thay đổi</TableHead>
                  <TableHead className="text-right">Tồn sau GD</TableHead>
                  <TableHead>Chứng từ / Người thực hiện</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.length === 0 ? (
                  <TableRow><TableCell colSpan={6} className="text-center py-6 text-surface-500">Chưa có biến động tồn nào.</TableCell></TableRow>
                ) : (
                  data.items.map((m) => (
                    <TableRow key={m.movement_id}>
                      <TableCell className="text-xs tabular-nums text-surface-600">{formatDateTime(m.created_at)}</TableCell>
                      <TableCell>
                        {m.movement_type === 'RECEIPT' && <Badge variant="success">Nhập kho</Badge>}
                        {m.movement_type === 'SALE' && <Badge variant="outline">Bán hàng</Badge>}
                        {m.movement_type === 'ADJUST' && <Badge variant="warning">Điều chỉnh</Badge>}
                      </TableCell>
                      <TableCell className="text-xs font-mono">
                        #{m.batch_id} {m.expiry_date ? `(${m.expiry_date})` : '(Không HSD)'}
                      </TableCell>
                      <TableCell className="text-right font-bold tabular-nums">
                        <span className={m.qty_change > 0 ? 'text-success-600' : 'text-danger-600'}>
                          {m.qty_change > 0 ? `+${m.qty_change}` : m.qty_change}
                        </span>
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">{m.balance_after}</TableCell>
                      <TableCell className="text-xs">
                        <div className="font-mono font-medium">{m.document_ref}</div>
                        <div className="text-surface-500">{m.actor_name}{m.note ? ` · ${m.note}` : ''}</div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
};
