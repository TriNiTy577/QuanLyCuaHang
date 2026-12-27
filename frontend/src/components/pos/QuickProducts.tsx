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
  const items = products.data?.data ?? [];
  const single = !products.isError && items.length === 1 && count <= 1 && page === 1;
  const close = <Button size="sm" variant="ghost" aria-label="Đóng danh mục" onClick={onDismiss}><XIcon size={16} /></Button>;
  const choices = items.map(product => (
    <button key={product.id} type="button" onClick={() => onPick(product.id)}
      disabled={busy || product.currentStock <= 0 || product.status !== 'ACTIVE'}
      title={product.name}
      className={'flex min-w-0 rounded-md border border-surface-200 px-2 py-1.5 text-left text-sm enabled:hover:border-primary-500 enabled:hover:bg-primary-50 disabled:opacity-60 ' +
        (single ? 'flex-1 flex-wrap items-center justify-between gap-x-3' : 'flex-col justify-between')}>
      <span className="line-clamp-2 break-words font-medium">{product.name}</span>
      <span className="flex flex-wrap items-center gap-x-2 text-xs tabular-nums">
        {product.currentStock > 0 ? <>
          <strong className="text-primary-700">{formatCurrency(product.price)}</strong>
          <span className="text-surface-600">Còn {product.currentStock} {product.unit}</span>
        </> : 'Hết hàng'}
      </span>
    </button>
  ));

  return (
    <section aria-label={group.name} className="till-picker mb-3 rounded-lg border border-surface-200 bg-white p-2">
      <div className="flex items-center justify-between gap-2 text-sm">
        <h2 className={(single ? 'max-w-[28%]' : 'flex-1') + ' truncate px-1 font-semibold'} title={group.name}>{group.name}</h2>
        {single && choices}
        {(page > 1 || count > size) && <>
          <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Trước</Button>
          <span>{page}/{Math.max(page, Math.ceil(count / size))}</span>
          <Button size="sm" variant="outline" disabled={page * size >= count} onClick={() => setPage(page + 1)}>Sau</Button>
        </>}
        {close}
      </div>
      {products.isError ? <Button variant="outline" size="sm" onClick={() => void products.refetch()}>Thử tải lại</Button>
        : products.isLoading ? <p className="text-sm">Đang tải sản phẩm…</p>
        : !items.length ? <p className="text-sm text-surface-600">Nhóm này chưa có hàng đang bán.</p>
        : !single && <div className="till-picker-grid mt-1 grid max-h-52 grid-cols-2 gap-1.5 overflow-y-auto sm:grid-cols-3 xl:grid-cols-4">
          {choices}
        </div>}
    </section>
  );
}
