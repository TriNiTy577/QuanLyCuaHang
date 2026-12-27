import { Link, useParams } from 'react-router';
import { ArrowLeftIcon, PrinterIcon } from 'lucide-react';
import { useOrder } from '@/api/orders';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { BatchSummary } from '@/components/pos/BatchSummary';
import { formatCurrency, formatDateTime } from '@/utils/format';
import { type OrderStatus } from '@/types/api';

const labels: Record<OrderStatus, string> = {
  OPEN: 'Đang xử lý', DRAFT: 'Giỏ nháp', AWAITING_QR: 'Chờ chuyển khoản',
  PENDING_REVIEW: 'Chờ đối chiếu', PAID: 'Đã thanh toán', CANCELLED: 'Đã hủy',
};

export const OrderDetailPage = () => {
  const { id } = useParams();
  const valid = !!id && /^[1-9]\d*$/.test(id);
  const query = useOrder(valid ? id : undefined, { staleTime: 0, retry: false });
  const order = query.data;
  if (!valid || query.isError || !order) {
    return <div className="space-y-3">
      <Link to="/shifts" className="text-primary-700">Về danh sách ca</Link>
      {valid && query.isPending ? <p>Đang tải đơn hàng…</p> :
        <p role="alert">{query.error ? query.error.message : 'Không tìm thấy đơn hàng.'}</p>}
    </div>;
  }
  const paid = order.status === 'PAID';
  const payment = order.payments[0];
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="no-print flex items-center justify-between gap-3">
        <Link to={'/shifts/' + order.shiftId} className="flex items-center gap-2 text-sm text-primary-700">
          <ArrowLeftIcon size={16} /> Ca #{order.shiftId}
        </Link>
        {paid && <Button variant="outline" onClick={() => window.print()}><PrinterIcon size={16} /> In hóa đơn</Button>}
      </div>
      <Card className="print-area space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-bold">{paid ? 'Hóa đơn ' : 'Đơn hàng '}{order.refCode}</h1>
          <span className={paid ? 'font-semibold text-success-700' : 'font-medium'}>{labels[order.status]}</span>
        </div>
        <p className="text-sm text-surface-600">Ca #{order.shiftId} · {order.cashierName || '—'} · {formatDateTime(order.paidAt || order.createdAt)}</p>
        <ul className="divide-y divide-surface-100 border-y border-surface-200">
          {order.items.map(item => <li key={item.id} className="flex items-start justify-between gap-2 py-3 text-sm">
            <div>
              <p className="font-semibold">{item.skuName}</p>
              <p>{item.quantity} {item.unit} × {formatCurrency(item.price)}</p>
              {(paid || order.status === 'DRAFT') && <BatchSummary item={item} paid={paid} />}
            </div>
            <strong className="whitespace-nowrap">{formatCurrency(item.lineTotal)}</strong>
          </li>)}
          {!order.items.length && <li className="py-3">Đơn chưa có sản phẩm.</li>}
        </ul>
        <dl className="ml-auto grid max-w-md grid-cols-[1fr_auto] gap-2 text-sm tabular-nums [&_dd]:text-right">
          <dt>Tạm tính</dt><dd>{formatCurrency(order.subtotal)}</dd>
          {!!order.discount && <><dt>Giảm giá</dt><dd>−{formatCurrency(order.discount)}</dd></>}
          <dt className="font-bold">Tổng cộng</dt><dd className="font-bold">{formatCurrency(order.total)}</dd>
          {paid && payment?.status === 'SUCCESS' && <>
            <dt>Thanh toán</dt><dd>{payment.method === 'QR' ? 'Chuyển khoản QR' : 'Tiền mặt'}</dd>
            {payment.method === 'CASH' && payment.cashGiven != null && <>
              <dt>Khách đưa</dt><dd>{formatCurrency(payment.cashGiven)}</dd>
              <dt>Tiền thừa</dt><dd>{formatCurrency(payment.changeAmount ?? 0)}</dd>
            </>}
          </>}
        </dl>
      </Card>
    </div>
  );
};
