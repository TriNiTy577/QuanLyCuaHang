import { Link } from 'react-router';
import {
  TrendingUpIcon,
  BanknoteIcon,
  QrCodeIcon,
  AlertTriangleIcon,
  SlidersHorizontalIcon,
  TagIcon,
  BellIcon,
  BarChart3Icon,
  ChevronRightIcon,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { cn } from '@/utils/cn';
import { formatCurrency } from '@/utils/format';
import { PendingApprovalsCard } from '@/components/features/shifts/PendingApprovalsCard';
import { useDashboardSummary } from '@/api/sprint3to5';

export const DashboardPage = () => {
  const { data: summary, isLoading } = useDashboardSummary();

  const kpis = [
    {
      name: 'Doanh thu hôm nay',
      value: summary ? formatCurrency(summary.today_revenue) : '—',
      sub: summary ? `${summary.today_orders_count} đơn đã thanh toán` : 'Đang tải...',
      icon: TrendingUpIcon,
      href: '/reports',
      color: 'text-primary-700 bg-primary-50',
    },
    {
      name: 'Thu tiền mặt hôm nay',
      value: summary ? formatCurrency(summary.today_cash_revenue) : '—',
      sub: 'Ghi nhận vào két ca thu ngân',
      icon: BanknoteIcon,
      href: '/reports',
      color: 'text-success-700 bg-success-50',
    },
    {
      name: 'Thu chuyển khoản QR',
      value: summary ? formatCurrency(summary.today_qr_revenue) : '—',
      sub: 'Đối soát tự động qua webhook',
      icon: QrCodeIcon,
      href: '/reports',
      color: 'text-primary-600 bg-primary-50',
    },
    {
      name: 'Cảnh báo tồn & cận hạn',
      value: summary ? `${summary.total_alerts_count}` : '—',
      sub: summary ? `${summary.low_stock_count} tồn thấp · ${summary.near_expiry_count} cận/hết hạn` : 'Đang tải...',
      icon: BellIcon,
      href: '/alerts',
      color:
        summary && summary.total_alerts_count > 0
          ? 'text-danger-600 bg-danger-50'
          : 'text-success-700 bg-success-50',
    },
  ];

  const actionCards = [
    {
      name: 'Ngoại lệ thanh toán QR',
      count: summary?.qr_exceptions_count ?? 0,
      desc: 'Đơn sai số tiền & tiền về chưa khớp',
      href: '/qr-exceptions',
      icon: AlertTriangleIcon,
    },
    {
      name: 'Điều chỉnh tồn chờ duyệt',
      count: summary?.pending_adjustments_count ?? 0,
      desc: 'Đề xuất kiểm kê / hủy hàng hết hạn',
      href: '/stock-adjustments',
      icon: SlidersHorizontalIcon,
    },
    {
      name: 'Tem đổi giá chưa thay kệ',
      count: summary?.pending_labels_count ?? 0,
      desc: 'Xuất in tem mới để khớp giá POS',
      href: '/label-reprints',
      icon: TagIcon,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-surface-900">Tổng quan cửa hàng</h1>
          <p className="text-sm text-surface-500 mt-0.5">
            Doanh thu trong ngày, cảnh báo kho và công việc chờ xử lý
          </p>
        </div>
        <Link to="/reports">
          <Button variant="outline" size="sm">
            <BarChart3Icon className="h-4 w-4" />
            Báo cáo chi tiết
          </Button>
        </Link>
      </div>

      <PendingApprovalsCard />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {kpis.map((stat) => {
          const Icon = stat.icon;
          return (
            <Link key={stat.name} to={stat.href} className="group block">
              <Card className="border-surface-200 hover:border-primary-300 transition-colors">
                <CardContent className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-surface-500">{stat.name}</p>
                      <p className="text-2xl font-bold tracking-tight text-surface-900 mt-1 tabular-nums truncate">
                        {isLoading ? '...' : stat.value}
                      </p>
                      <p className="text-xs text-surface-500 mt-1">{stat.sub}</p>
                    </div>
                    <div className={cn('p-2.5 rounded-lg shrink-0', stat.color)}>
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      <div>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-surface-500 mb-3">
          Cần xử lý
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          {actionCards.map((c) => {
            const Icon = c.icon;
            return (
              <Link key={c.name} to={c.href} className="group block">
                <Card className="border-surface-200 hover:border-primary-300 transition-colors">
                  <CardContent className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Icon className="h-4 w-4 text-primary-600 shrink-0" aria-hidden="true" />
                        <p className="text-sm font-semibold text-surface-900 truncate">{c.name}</p>
                      </div>
                      <p className="text-xs text-surface-500 mt-1">{c.desc}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={cn(
                          'flex h-7 min-w-[28px] items-center justify-center rounded-full px-2 text-xs font-semibold tabular-nums',
                          c.count > 0
                            ? 'bg-warning-50 text-warning-700 border border-warning-200'
                            : 'bg-surface-100 text-surface-500'
                        )}
                      >
                        {c.count}
                      </span>
                      <ChevronRightIcon className="h-4 w-4 text-surface-400 group-hover:text-primary-600 transition-colors" />
                    </div>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
};