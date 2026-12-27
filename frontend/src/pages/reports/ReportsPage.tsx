import { useState } from 'react';
import { DownloadIcon, BarChart3Icon, QrCodeIcon, PackageXIcon } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/Tabs';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { formatCurrency, formatDate, formatDateTime } from '@/utils/format';
import {
  useRevenueReport,
  useQrReconciliationReport,
  useInventoryLossReport,
  buildReportCsvUrl,
} from '@/api/sprint3to5';

function ymdOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}

const LOSS_REASON_LABELS: Record<string, string> = {
  STOCKTAKE: 'Kiểm kê thiếu',
  EXPIRED: 'Hủy hết hạn',
  DAMAGED: 'Hàng hỏng',
};

export const ReportsPage = () => {
  const [from, setFrom] = useState(ymdOffset(-6));
  const [to, setTo] = useState(ymdOffset(0));
  const [group, setGroup] = useState<'day' | 'shift'>('day');

  const revQ = useRevenueReport(from, to, group);
  const qrQ = useQrReconciliationReport(from, to);
  const invQ = useInventoryLossReport(from, to);

  const setPreset = (days: number) => {
    setFrom(ymdOffset(-days));
    setTo(ymdOffset(0));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-surface-900">Báo cáo vận hành</h1>
          <p className="text-surface-500">Chọn khoảng thời gian để xem số liệu và xuất tệp CSV.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[0, 6, 29].map(days => {
            const active = from === ymdOffset(-days) && to === ymdOffset(0);
            return <Button key={days} aria-pressed={active} variant={active ? 'default' : 'outline'} size="sm"
              onClick={() => setPreset(days)}>{days === 0 ? 'Hôm nay' : (days + 1) + ' ngày'}</Button>;
          })}
          <Input type="date" aria-label="Từ ngày" max={to} value={from} onChange={(e) => setFrom(e.target.value)} className="w-36 h-8" />
          <span className="text-surface-400">→</span>
          <Input type="date" aria-label="Đến ngày" min={from} value={to} onChange={(e) => setTo(e.target.value)} className="w-36 h-8" />
        </div>
      </div>

      <Tabs defaultValue="revenue">
        <TabsList>
          <TabsTrigger value="revenue"><BarChart3Icon className="h-4 w-4 mr-1.5" /> Doanh thu</TabsTrigger>
          <TabsTrigger value="qr"><QrCodeIcon className="h-4 w-4 mr-1.5" /> Đối soát QR</TabsTrigger>
          <TabsTrigger value="inventory"><PackageXIcon className="h-4 w-4 mr-1.5" /> Tồn kho & Hao hụt</TabsTrigger>
        </TabsList>

        {/* TAB 1: DOANH THU */}
        <TabsContent value="revenue" className="mt-4 space-y-4">
          <div className="report-totals grid grid-cols-2 gap-y-2 rounded-lg border border-surface-200 bg-white py-3 lg:grid-cols-4">
            <SummaryCard label="Tổng doanh thu" value={formatCurrency(revQ.data?.summary.grand_total ?? 0)} accent="text-primary-600" />
            <SummaryCard label="Tiền mặt" value={formatCurrency(revQ.data?.summary.cash_total ?? 0)} accent="text-success-600" />
            <SummaryCard label="Chuyển khoản QR" value={formatCurrency(revQ.data?.summary.qr_total ?? 0)} accent="text-blue-600" />
            <SummaryCard label="Tổng đơn hoàn tất" value={`${revQ.data?.summary.order_count ?? 0} đơn`} />
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-base">Chi tiết doanh thu</CardTitle>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Nhóm báo cáo doanh thu"
                  value={group}
                  onChange={(e) => setGroup(e.target.value as 'day' | 'shift')}
                  className="h-9 rounded-lg border border-surface-300 bg-white px-2.5 text-sm"
                >
                  <option value="day">Theo ngày</option>
                  <option value="shift">Theo ca làm việc</option>
                </select>
                <a href={buildReportCsvUrl('revenue', { from, to, group })} download>
                  <Button variant="outline" size="sm">
                    <DownloadIcon className="h-4 w-4 mr-1.5" /> Xuất CSV
                  </Button>
                </a>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{group === 'day' ? 'Ngày' : 'Ca làm việc'}</TableHead>
                    <TableHead className="text-right">Số đơn</TableHead>
                    <TableHead className="text-right">Tiền mặt</TableHead>
                    <TableHead className="text-right">QR</TableHead>
                    <TableHead className="text-right">Tổng doanh thu</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(revQ.data?.items.length ?? 0) === 0 ? (
                    <TableRow><TableCell colSpan={5} className="text-center py-8 text-surface-500">Không có giao dịch trong khoảng thời gian này.</TableCell></TableRow>
                  ) : (
                    revQ.data!.items.map((r) => (
                      <TableRow key={r.period}>
                        <TableCell className="font-medium">{group === 'day' ? formatDate(r.period) : r.period}</TableCell>
                        <TableCell className="text-right tabular-nums">{r.order_count}</TableCell>
                        <TableCell className="text-right tabular-nums text-success-700">{formatCurrency(r.cash_total)}</TableCell>
                        <TableCell className="text-right tabular-nums text-primary-700">{formatCurrency(r.qr_total)}</TableCell>
                        <TableCell className="text-right font-bold tabular-nums">{formatCurrency(r.grand_total)}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: ĐỐI SOÁT QR */}
        <TabsContent value="qr" className="mt-4 space-y-4">
          <div className="report-totals grid grid-cols-2 gap-y-2 rounded-lg border border-surface-200 bg-white py-3 lg:grid-cols-4">
            <SummaryCard
              label={`Khớp tự động (${qrQ.data?.summary.matched_auto_count ?? 0})`}
              value={formatCurrency(qrQ.data?.summary.matched_auto_amount ?? 0)}
              accent="text-success-600"
            />
            <SummaryCard
              label={`Xác nhận thủ công (${qrQ.data?.summary.manual_count ?? 0})`}
              value={formatCurrency(qrQ.data?.summary.manual_amount ?? 0)}
              accent="text-primary-600"
            />
            <SummaryCard
              label={`Chờ xử lý (${qrQ.data?.summary.pending_review_count ?? 0})`}
              value={formatCurrency(qrQ.data?.summary.pending_review_amount ?? 0)}
              accent="text-warning-600"
            />
            <SummaryCard
              label={`Tiền về chưa khớp (${qrQ.data?.summary.unmatched_late_count ?? 0})`}
              value={formatCurrency(qrQ.data?.summary.unmatched_late_amount ?? 0)}
              accent="text-danger-600"
            />
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Danh sách giao dịch QR</CardTitle>
              <a href={buildReportCsvUrl('qr-reconciliation', { from, to })} download>
                <Button variant="outline" size="sm">
                  <DownloadIcon className="h-4 w-4 mr-1.5" /> Xuất CSV
                </Button>
              </a>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Mã đơn</TableHead>
                    <TableHead className="text-right">Số tiền</TableHead>
                    <TableHead>Trạng thái đơn</TableHead>
                    <TableHead>Phương thức đối soát</TableHead>
                    <TableHead>Mã GD NH</TableHead>
                    <TableHead>Thời điểm</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(qrQ.data?.items.length ?? 0) === 0 ? (
                    <TableRow><TableCell colSpan={6} className="text-center py-8 text-surface-500">Chưa có giao dịch QR trong kỳ.</TableCell></TableRow>
                  ) : (
                    qrQ.data!.items.map((r) => (
                      <TableRow key={r.payment_id}>
                        <TableCell className="font-mono font-semibold">{r.ref_code}</TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">{formatCurrency(r.amount)}</TableCell>
                        <TableCell>
                          <Badge variant={r.order_status === 'PAID' ? 'success' : r.order_status === 'PENDING_REVIEW' ? 'danger' : 'warning'}>
                            {r.order_status}
                          </Badge>
                        </TableCell>
                        <TableCell>{r.confirm_method === 'WEBHOOK' ? 'Tự động' : r.confirm_method === 'MANUAL' ? 'Chủ cửa hàng xác nhận' : '—'}</TableCell>
                        <TableCell className="font-mono text-xs">{r.bank_txn_id || '—'}</TableCell>
                        <TableCell className="text-xs text-surface-500 tabular-nums">{formatDateTime(r.paid_at || r.created_at)}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: TỒN KHO & HAO HỤT (US-20) */}
        <TabsContent value="inventory" className="mt-4 space-y-4">
          <div className="report-totals grid grid-cols-2 gap-y-2 rounded-lg border border-surface-200 bg-white py-3 lg:grid-cols-4">
            <SummaryCard label="Tổng tồn còn hạn" value={`${invQ.data?.summary.total_valid_qty ?? 0} SP`} accent="text-primary-600" />
            <SummaryCard label="Tổng hao hụt đã duyệt" value={`${invQ.data?.summary.total_loss_qty ?? 0} SP`} accent="text-danger-600" />
            <SummaryCard label="Hủy hết hạn / Hàng hỏng" value={`${invQ.data?.summary.loss_expired ?? 0} / ${invQ.data?.summary.loss_damaged ?? 0}`} accent="text-warning-600" />
            <SummaryCard label="Chênh lệch kiểm kê" value={`${invQ.data?.summary.loss_stocktake ?? 0} SP`} />
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Chi tiết hao hụt đã duyệt trong kỳ</CardTitle>
              <a href={buildReportCsvUrl('inventory', { from, to })} download>
                <Button variant="outline" size="sm">
                  <DownloadIcon className="h-4 w-4 mr-1.5" /> Xuất CSV
                </Button>
              </a>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Phiếu</TableHead>
                    <TableHead>Sản phẩm</TableHead>
                    <TableHead>Loại hao hụt</TableHead>
                    <TableHead className="text-right">SL hao hụt</TableHead>
                    <TableHead>Lý do</TableHead>
                    <TableHead>Người duyệt</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(invQ.data?.items.length ?? 0) === 0 ? (
                    <TableRow><TableCell colSpan={6} className="text-center py-8 text-surface-500">Không ghi nhận hao hụt nào trong kỳ.</TableCell></TableRow>
                  ) : (
                    invQ.data!.items.map((it) => (
                      <TableRow key={it.adjustment_id}>
                        <TableCell className="font-mono text-xs">#{it.adjustment_id}</TableCell>
                        <TableCell>
                          <div className="font-medium">{it.sku_name}</div>
                          <div className="text-xs text-surface-500">{it.internal_code}</div>
                        </TableCell>
                        <TableCell><Badge variant="warning">{LOSS_REASON_LABELS[it.reason_type] || it.reason_type}</Badge></TableCell>
                        <TableCell className="text-right font-bold text-danger-600 tabular-nums">-{it.loss_qty} {it.unit}</TableCell>
                        <TableCell className="text-xs text-surface-700">{it.reason_note}</TableCell>
                        <TableCell className="text-xs text-surface-500">
                          <div>{it.approved_by_name}</div>
                          <div>{it.decided_at ? formatDateTime(it.decided_at) : ''}</div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

const SummaryCard = ({ label, value, accent = 'text-surface-900' }: { label: string; value: string; accent?: string }) => (
  <div className="min-w-0 break-words border-surface-200 px-4 even:border-l lg:border-l lg:first:border-l-0">
      <p className="text-xs font-medium text-surface-500">{label}</p>
      <p className={`mt-1 text-xl font-semibold tabular-nums ${accent}`}>{value}</p>
  </div>
);
