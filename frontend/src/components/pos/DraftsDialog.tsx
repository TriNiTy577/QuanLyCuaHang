import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { orderApi } from '@/api/orders';
import type { Order } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/Dialog';
import { formatCurrency } from '@/utils/format';

type DraftRow = {
  order_id: number;
  shift_id: number;
  ref_code: string;
  status: string;
  total_amount: number;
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
  const list = useQuery({
    queryKey: ['orders', 'drafts', shiftId],
    staleTime: 0,
    gcTime: 0,
    queryFn: async () => {
      const { data } = await apiClient.get<{ items: DraftRow[] }>('/orders', { params: { shift_id: shiftId } });
      return data.items.filter(row => row.shift_id === shiftId && row.status === 'DRAFT' && row.total_amount > 0);
    },
  });

  const resume = async (id: number) => {
    if (loading !== null) return;
    setLoading(id);
    setError('');
    try {
      const draft = await orderApi.getOrder(id);
      if (draft?.id !== id || draft.shiftId !== shiftId || draft.status !== 'DRAFT' || !draft.items.length) {
        setError('Giỏ này đã thay đổi. Hãy chọn giỏ khác.');
        void list.refetch();
        return;
      }
      onResume(draft);
    } catch {
      setError('Chưa mở được giỏ. Vui lòng thử lại.');
    } finally {
      setLoading(null);
    }
  };

  return (
    <Dialog open onOpenChange={open => { if (!open && loading === null) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Giỏ treo trong ca #{shiftId}</DialogTitle>
          <DialogDescription>Giỏ chưa thanh toán trong 200 đơn gần nhất của ca. Hàng chưa được giữ trong kho.</DialogDescription>
        </DialogHeader>
        {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
        {list.isError ? <Button variant="outline" onClick={() => void list.refetch()}>Tải lại danh sách</Button>
          : list.isPending ? <p className="text-sm">Đang tìm giỏ…</p>
          : list.data.length === 0 ? <p className="text-sm text-surface-600">Chưa có giỏ treo.</p>
          : <ul className="divide-y divide-surface-200">
            {list.data.map(row => (
              <li key={row.order_id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
                <span className="flex-1 font-mono">{row.ref_code}</span>
                <strong>{formatCurrency(row.total_amount)}</strong>
                <Button size="sm" disabled={loading !== null} onClick={() => void resume(row.order_id)}>
                  {loading === row.order_id ? 'Đang mở…' : 'Mở giỏ'}
                </Button>
              </li>
            ))}
          </ul>}
      </DialogContent>
    </Dialog>
  );
}
