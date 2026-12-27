import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { orderApi } from '@/api/orders';
import type { Order } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/Dialog';
import { formatCurrency, formatDateTime } from '@/utils/format';

type DraftRow = {
  order_id: number;
  shift_id: number;
  ref_code: string;
  status: string;
  total_amount: number;
  created_at?: string;
};

interface Props {
  shiftId: number;
  onClose: () => void;
  onResume: (draft: Order) => void;
}

// A parked cart is an existing server draft, never a separate copy of a sale.
export function DraftsDialog({ shiftId, onClose, onResume }: Props) {
  const [loading, setLoading] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<Order | null>(null);
  const list = useQuery({
    queryKey: ['orders', 'drafts', shiftId],
    staleTime: 0,
    gcTime: 0,
    queryFn: async () => {
      const { data } = await apiClient.get<{ items: DraftRow[] }>('/orders', { params: { shift_id: shiftId } });
      return data.items.filter(row => row.shift_id === shiftId && row.status === 'DRAFT' && row.total_amount > 0);
    },
  });

  const readDraft = async (id: number, previewOnly = false) => {
    if (loading !== null) return;
    setPreview(null);
    if (previewOnly && preview?.id === id) return;
    setLoading(id);
    setError('');
    try {
      const draft = await orderApi.getOrder(id);
      if (draft?.id !== id || draft.shiftId !== shiftId || draft.status !== 'DRAFT' || !draft.items.length) {
        setError('Giỏ này đã thay đổi. Hãy chọn giỏ khác.');
        void list.refetch();
        return;
      }
      if (previewOnly) setPreview(draft);
      else onResume(draft);
    } catch {
      setError('Chưa mở được giỏ. Vui lòng thử lại.');
    } finally {
      setLoading(null);
    }
  };

  return (
    <Dialog open onOpenChange={open => { if (!open && loading === null) onClose(); }}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Giỏ treo trong ca #{shiftId}</DialogTitle>
          <DialogDescription>Đơn nháp trong 200 đơn gần nhất của ca. Giỏ treo chưa giữ hàng trong kho.</DialogDescription>
        </DialogHeader>
        {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
        {list.isError ? <Button variant="outline" onClick={() => void list.refetch()}>Tải lại danh sách</Button>
          : list.isPending ? <p className="text-sm">Đang tìm giỏ…</p>
          : list.data.length === 0 ? <p className="text-sm text-surface-600">Chưa có giỏ treo.</p>
          : <ul className="divide-y divide-surface-200">
            {list.data.map(row => (
              <li key={row.order_id} className="py-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex-1">
                    <div className="font-mono font-medium">{row.ref_code}</div>
                    {row.created_at && <time className="text-xs text-surface-600" dateTime={row.created_at}>
                      {formatDateTime(row.created_at)}
                    </time>}
                  </div>
                  <strong className="mr-1 tabular-nums">{formatCurrency(row.total_amount)}</strong>
                  <Button size="sm" variant="outline" disabled={loading !== null} aria-expanded={preview?.id === row.order_id}
                    onClick={() => void readDraft(row.order_id, true)}>
                    {preview?.id === row.order_id ? 'Thu gọn' : 'Xem hàng'}
                  </Button>
                  <Button size="sm" disabled={loading !== null} onClick={() => void readDraft(row.order_id)}>
                    {loading === row.order_id ? 'Đang tải…' : 'Mở giỏ'}
                  </Button>
                </div>
                {preview?.id === row.order_id && (
                  <ul aria-label={'Hàng trong giỏ ' + row.ref_code} className="mt-2 space-y-1 rounded-md bg-surface-50 p-3">
                    {preview.items.map(item => (
                      <li key={item.id} className="flex items-baseline justify-between gap-3">
                        <span>{item.skuName} × {item.quantity} {item.unit}</span>
                        <span className="whitespace-nowrap tabular-nums">{formatCurrency(item.lineTotal)}</span>
                      </li>
                    ))}
                    {!!preview.discount && <li className="flex justify-between text-primary-700">
                      <span>Giảm giá</span><span>−{formatCurrency(preview.discount)}</span>
                    </li>}
                  </ul>
                )}
              </li>
            ))}
          </ul>}
      </DialogContent>
    </Dialog>
  );
}
