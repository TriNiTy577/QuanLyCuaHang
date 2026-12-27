import type { OrderItem } from '@/types/api';

export function BatchSummary({ item, paid = false }: { item: OrderItem; paid?: boolean }) {
  if (!item.batches) return null;
  const missing = !paid && item.batches.reduce((sum, b) => sum + b.quantity, 0) < item.quantity;
  if (!item.batches.length && !missing) return null;
  const labels = item.batches.map(b => {
    const expiry = b.expiry_date ? ' · HSD ' + b.expiry_date.split('-').reverse().join('/') : '';
    return 'Lô #' + b.batch_id + ' × ' + b.quantity + expiry;
  });
  return <span className="text-xs text-surface-600">
    {labels.length > 0 && (paid ? 'Đã xuất ' : 'Dự kiến ') + labels.join(' / ')}
    {missing && <span className="font-semibold text-danger-700"> Thiếu hàng khả dụng</span>}
  </span>;
}
