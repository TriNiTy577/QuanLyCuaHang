import { useState } from 'react';
import { Link } from 'react-router';
import { ArrowRightIcon, ChevronRightIcon } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { formatCurrency } from '@/utils/format';
import { useAlerts, useDashboardSummary, useRevenueReport } from '@/api/sprint3to5';

const dayKey = (date: Date) => [
  date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0'),
].join('-');

function WeekSales({ today, revenue, waiting }: { today: Date; revenue?: number; waiting: boolean }) {
  const [selected, select] = useState<string | null>(null);
  const dates = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(today);
    date.setDate(date.getDate() + i - 6);
    return dayKey(date);
  });
  const report = useRevenueReport(dates[0], dates[6], 'day');
  const values = dates.map((date, i) => {
    const amount = report.data?.items.find(item => item.period === date)?.grand_total;
    return i === 6 && revenue != null ? revenue : Number(amount ?? 0);
  });
  const max = Math.max(0, ...values);
  const tick = (value: number) => {
    if (value < 1_000_000) return formatCurrency(value);
    const billions = value >= 1_000_000_000;
    const scaled = value / (billions ? 1_000_000_000 : 1_000_000);
    return scaled.toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + (billions ? ' tỷ ₫' : ' tr ₫');
  };
  const index = selected && dates.includes(selected) ? dates.indexOf(selected) : 6;
  const label = (key: string) => key.slice(8) + '/' + key.slice(5, 7);

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Doanh thu 7 ngày</h2>
        {report.data && !waiting && <p className="text-sm text-surface-600" aria-live="polite">
          {label(dates[index])} <strong className="ml-2 text-surface-900">{formatCurrency(values[index])}</strong>
        </p>}
      </div>
      {report.isError ? <button className="mt-4 text-sm text-primary-700" onClick={() => void report.refetch()}>Chưa tải được doanh thu. Thử lại</button>
        : !report.data || waiting ? <p className="py-6 text-sm text-surface-500">Đang tải doanh thu…</p>
        : <div className="relative mt-3">
          {!max && <p className="pointer-events-none absolute inset-x-0 top-8 text-center text-sm text-surface-500">Chưa có giao dịch trong 7 ngày qua.</p>}
          <div className="flex items-start gap-2 pt-1">
            {max > 0 && <div aria-hidden="true" className="relative h-24 shrink-0 text-right text-xs text-surface-500">
              <span className="block -translate-y-1/2" title={formatCurrency(max)}>{tick(max)}</span>
              <span className="absolute right-0 top-1/2 -translate-y-1/2 whitespace-nowrap" title={formatCurrency(max / 2)}>{tick(max / 2)}</span>
              <span className="absolute bottom-0 right-0 translate-y-1/2">0</span>
            </div>}
            <div className="relative grid min-w-0 flex-1 grid-cols-7" role="group" aria-label="Xem doanh thu từng ngày">
              {max > 0 && <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-12 border-t border-dashed border-surface-200" />}
              {dates.map((date, i) => (
                <button key={date} type="button" aria-pressed={index === i}
                  className="relative min-w-0 text-[10px] sm:text-xs text-surface-600 focus-visible:outline-primary-600 hover:bg-primary-50"
                  aria-label={label(date) + ' · ' + formatCurrency(values[i])}
                  onFocus={() => select(date)} onClick={() => select(date)} onMouseEnter={() => select(date)}>
                  <span className="flex h-24 items-end justify-center border-y border-surface-200">
                    <span className={'w-1/2 max-w-12 rounded-t-sm ' + (index === i ? 'bg-primary-600' : 'bg-primary-200')}
                      style={{ height: (max ? values[i] * 100 / max : 0) + '%', minHeight: values[i] ? 2 : 0 }} />
                  </span>
                  <span className={'mt-2 block ' + (index === i ? 'font-semibold text-primary-700' : '')}>{label(date)}</span>
                </button>
              ))}
            </div>
          </div>
        </div>}
    </Card>
  );
}

function StockPriorities() {
  const alerts = useAlerts();
  const data = alerts.data;
  const rows = [
    ...(data?.near_expiry ?? []).map(item => ({
      sku: item.sku_id, key: 'lot-' + item.batch_id, name: item.sku_name,
      note: 'Lô #' + item.batch_id + ' · ' + item.qty_on_hand + ' ' + item.unit,
      status: item.severity === 'EXPIRED' ? 'Hết hạn' : 'Còn ' + item.days_left + ' ngày',
      urgency: item.severity === 'EXPIRED' ? 0 : 2,
    })),
    ...(data?.low_stock ?? []).map(item => ({
      sku: item.sku_id, key: 'sku-' + item.sku_id, name: item.sku_name,
      note: 'Còn ' + item.available_qty + ' / ' + item.min_stock_threshold + ' ' + item.unit,
      status: 'Nhập thêm ' + item.shortage + ' ' + item.unit, urgency: 1,
    })),
  ].sort((a, b) => a.urgency - b.urgency);
  const groups = new Map<number, typeof rows>();
  for (const row of rows) {
    const group = groups.get(row.sku);
    if (group) group.push(row);
    else groups.set(row.sku, [row]);
  }

  return (
    <Card className="px-4">
      <div className="flex flex-wrap items-center justify-between gap-2 py-3">
        <h2 className="font-semibold">Cảnh báo kho {data && '(' + rows.length + ')'}
          {groups.size < rows.length && <span className="ml-2 text-sm font-normal text-surface-600">{groups.size} mặt hàng</span>}</h2>
        <Link to="/alerts" className="inline-flex items-center gap-1 text-sm font-medium text-primary-700">Xem tất cả <ArrowRightIcon size={15} /></Link>
      </div>
      {alerts.isError ? <button className="pb-4 text-sm text-primary-700" onClick={() => void alerts.refetch()}>Chưa tải được cảnh báo. Thử lại</button>
        : !rows.length ? <p className="pb-4 text-sm text-surface-600">{data ? 'Không có hàng thiếu hoặc sắp hết hạn.' : 'Đang kiểm tra kho…'}</p>
        : <ul>{Array.from(groups.entries()).slice(0, 6).map(([sku, issues]) => (
          <li key={sku} className="border-t border-surface-100 py-2.5 text-sm">
            <p className="font-medium">{issues[0].name}</p>
            {issues.slice(0, 3).map(row => (
              <div key={row.key} className="mt-1 flex flex-wrap items-baseline justify-between gap-x-2">
                <span className="text-xs text-surface-600">{row.note}</span>
                <span className={'font-medium ' + (row.urgency === 0 ? 'text-danger-700' : 'text-warning-800')}>{row.status}</span>
              </div>
            ))}
            {issues.length > 3 && <Link className="text-xs text-primary-700" to="/alerts">Còn {issues.length - 3} cảnh báo khác</Link>}
          </li>
        ))}</ul>}
    </Card>
  );
}

export const DashboardPage = () => {
  const { data, isError, isPending, refetch } = useDashboardSummary();
  const today = new Date();
  const tasks = [
    { name: 'Ca chờ duyệt', count: data?.pending_shifts_count, path: '/shifts/pending' },
    { name: 'Thanh toán QR cần đối chiếu', count: data?.qr_exceptions_count, path: '/qr-exceptions' },
    { name: 'Điều chỉnh tồn chờ duyệt', count: data?.pending_adjustments_count, path: '/stock-adjustments' },
    { name: 'Tem giá chưa thay', count: data?.pending_labels_count, path: '/label-reprints' },
  ].sort((a, b) => (b.count ?? 0) - (a.count ?? 0));
  const sales = [
    { name: 'Doanh thu hôm nay', amount: data && formatCurrency(data.today_revenue) },
    { name: 'Tiền mặt', amount: data && formatCurrency(data.today_cash_revenue) },
    { name: 'Chuyển khoản QR', amount: data && formatCurrency(data.today_qr_revenue) },
    { name: 'Đơn đã thanh toán', amount: data?.today_orders_count },
  ];

  return (
    <div className="space-y-4 tabular-nums">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Tổng quan cửa hàng</h1>
          <p className="text-sm text-surface-600">{today.toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
        </div>
        <Button asChild variant="outline" size="sm"><Link to="/reports">Báo cáo chi tiết <ArrowRightIcon size={16} /></Link></Button>
      </div>
      {isError && <button className="text-sm text-danger-700" onClick={() => void refetch()}>Không cập nhật được số liệu. Thử lại</button>}
      <Card>
        <dl className="grid grid-cols-2 gap-y-3 py-4 lg:grid-cols-4">
          {sales.map((item, i) => <div key={item.name} className="border-surface-200 px-4 even:border-l lg:border-l lg:first:border-l-0">
            <dt className="text-sm text-surface-600">{item.name}</dt>
            <dd className={'mt-1 break-words text-xl font-semibold tracking-tight xl:text-2xl ' + (i ? '' : 'text-primary-700')}>{item.amount ?? '—'}</dd>
          </div>)}
        </dl>
      </Card>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(280px,1fr)]">
        <div className="grid min-w-0 gap-4">
          <WeekSales waiting={isPending} today={today} revenue={data?.today_revenue} />
          <StockPriorities />
        </div>
        <Card className="px-4">
          <h2 className="py-3 font-semibold">Việc cần xử lý</h2>
          {tasks.map(task => <Link to={task.path} key={task.path}
            className="flex items-center gap-3 border-t border-surface-100 py-3.5 text-sm hover:text-primary-700">
            <span className="flex-1">{task.name}</span>
            <span className={task.count ? 'font-bold text-primary-700' : 'text-surface-500'}>{task.count ?? '—'}</span>
            <ChevronRightIcon className="text-surface-400" size={16} />
          </Link>)}
        </Card>
      </div>
    </div>
  );
};
