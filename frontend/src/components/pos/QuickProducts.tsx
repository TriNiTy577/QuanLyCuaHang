import { useState, useSyncExternalStore } from 'react';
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

// Đồng bộ số cột và kích thước trang. Chỉ tải lại khi số ô thay đổi.
function listenToResize(notify: () => void) {
  window.addEventListener('resize', notify);
  return () => window.removeEventListener('resize', notify);
}

function pickerPageSize() {
  const { innerWidth: width, innerHeight: height } = window;
  const columns = width < 640 ? 2 : width < 1280 ? 3 : 4;
  const rows = width >= 1024 && height < 820 ? 1 : 2;
  return columns * rows;
}

export function QuickProducts({ group, busy, onPick, onDismiss }: Props) {
  const size = useSyncExternalStore(listenToResize, pickerPageSize);
  // Giữ mặt hàng đầu trang cũ trong tầm nhìn khi thay đổi kích thước cửa sổ.
  const [offset, setOffset] = useState(0);
  const page = Math.floor(offset / size) + 1;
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
      <span className="line-clamp-2 break-words font-medium leading-snug">{product.name}</span>
      <span className="flex flex-wrap items-center gap-x-2 text-xs tabular-nums [&>span]:whitespace-nowrap">
        {product.currentStock > 0 ? <>
          <strong className="whitespace-nowrap text-primary-700">{formatCurrency(product.price)}</strong>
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
          <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setOffset((page - 2) * size)}>Trước</Button>
          <span className="tabular-nums" aria-live="polite">{page}/{Math.max(page, Math.ceil(count / size))}</span>
          <Button size="sm" variant="outline" disabled={page * size >= count} onClick={() => setOffset(page * size)}>Sau</Button>
        </>}
        {close}
      </div>
      {products.isError ? <Button variant="outline" size="sm" onClick={() => void products.refetch()}>Thử tải lại</Button>
        : products.isLoading ? <p className="text-sm">Đang tải sản phẩm…</p>
        : !items.length ? <p className="text-sm text-surface-600">Nhóm này chưa có hàng đang bán.</p>
        : !single && <div className="till-picker-grid mt-1 grid grid-cols-2 gap-1.5 sm:grid-cols-3 xl:grid-cols-4">
          {choices}
        </div>}
    </section>
  );
}
