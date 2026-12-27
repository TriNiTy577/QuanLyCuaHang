import { useState } from 'react';
import { XIcon } from 'lucide-react';
import { useSkus } from '@/api/skus';
import { formatCurrency } from '@/utils/format';
import { Button } from '@/components/ui/Button';

interface Props {
  group: { id?: number; name: string };
  busy: boolean;
  onPick: (id: number) => void;
  onDismiss: () => void;
}

export function QuickProducts({ group, busy, onPick, onDismiss }: Props) {
  const [page, setPage] = useState(1);
  const size = 8;
  const products = useSkus({ category_id: group.id, status: 'ACTIVE', page, size });
  const count = products.data?.total ?? 0;
  return (
    <section className="mb-3 rounded-lg border border-surface-200 bg-white p-3">
      <div className="mb-2 flex items-center justify-between gap-2 text-sm">
        <h2 className="flex-1 font-semibold">{group.name}</h2>
        {(page > 1 || count > size) && <>
          <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Trước</Button>
          <span>{page}/{Math.max(page, Math.ceil(count / size))}</span>
          <Button size="sm" variant="outline" disabled={page * size >= count} onClick={() => setPage(page + 1)}>Sau</Button>
        </>}
        <Button size="sm" variant="ghost" aria-label="Đóng danh mục" onClick={onDismiss}><XIcon size={16} /></Button>
      </div>
      {products.isError ? <Button variant="outline" size="sm" onClick={() => void products.refetch()}>Thử tải lại</Button>
        : products.isLoading ? <p className="text-sm">Đang tải sản phẩm…</p>
        : !products.data?.data.length ? <p className="text-sm text-surface-600">Nhóm này chưa có hàng đang bán.</p>
        : <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
          {products.data.data.map(product => (
            <button key={product.id} type="button" onClick={() => onPick(product.id)}
              disabled={busy || product.currentStock <= 0 || product.status !== 'ACTIVE'}
              className="flex flex-col justify-between rounded-md border border-surface-200 p-2 text-left text-sm enabled:hover:border-primary-500 enabled:hover:bg-primary-50 disabled:opacity-60">
              <span>{product.name}</span>
              <span className="mt-1 text-xs font-semibold text-primary-700">
                {product.currentStock > 0 ? formatCurrency(product.price) : 'Hết hàng'}
              </span>
            </button>
          ))}
        </div>}
    </section>
  );
}
