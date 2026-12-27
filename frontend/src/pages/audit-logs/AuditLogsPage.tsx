import { useState } from 'react';
import { ShieldCheckIcon, EyeIcon, ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/Dialog';
import { formatDateTime } from '@/utils/format';
import { useAuditLogs, type AuditLogRow } from '@/api/sprint3to5';

const ACTION_OPTIONS = [
  'ACCESS_DENIED',
  'LOGIN_FAILED',
  'ACCOUNT_CREATE',
  'ACCOUNT_LOCK',
  'ACCOUNT_UNLOCK',
  'PASSWORD_RESET',
  'ROLE_CHANGE',
  'PRICE_CHANGE',
  'LABEL_CONFIRM',
  'STOCK_APPROVE',
  'STOCK_REJECT',
  'SHIFT_VARIANCE',
  'SHIFT_APPROVE',
  'WEBHOOK_INVALID_SIGNATURE',
  'QR_AMOUNT_MISMATCH',
  'QR_MANUAL_CONFIRM',
  'QR_EXCEPTION_CANCEL',
  'ORDER_DISCOUNT',
  'WEBHOOK_RESOLVE',
];

export const AuditLogsPage = () => {
  const [action, setAction] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 25;
  const [selected, setSelected] = useState<AuditLogRow | null>(null);

  const { data, isLoading } = useAuditLogs({ action, from, to, page, size: pageSize });
  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-surface-900 flex items-center gap-2">
          <ShieldCheckIcon className="h-6 w-6 text-primary-600" />
          Nhật ký thao tác
        </h1>
        <p className="text-surface-500">
          Tra cứu thay đổi theo thời gian và người thực hiện. Nhật ký chỉ cho phép xem.
        </p>
      </div>

      <Card>
        <CardHeader className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <CardTitle className="text-base">Lịch sử thao tác ({total} bản ghi)</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Lọc loại thao tác"
              value={action}
              onChange={(e) => { setAction(e.target.value); setPage(1); }}
              className="h-9 rounded-lg border border-surface-300 bg-white px-2.5 text-sm"
            >
              <option value="">Tất cả loại thao tác</option>
              {ACTION_OPTIONS.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
            <Input type="date" aria-label="Từ ngày" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} className="w-36 h-9" />
            <span className="text-surface-400">→</span>
            <Input type="date" aria-label="Đến ngày" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} className="w-36 h-9" />
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Thời điểm</TableHead>
                <TableHead>Người thực hiện</TableHead>
                <TableHead>Thao tác</TableHead>
                <TableHead>Đối tượng</TableHead>
                <TableHead>Lý do / Ghi chú</TableHead>
                <TableHead className="text-right">Chi tiết</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={6} className="text-center py-8 text-surface-500">Đang tải...</TableCell></TableRow>
              ) : items.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="text-center py-8 text-surface-500">Không có dòng nhật ký phù hợp.</TableCell></TableRow>
              ) : (
                items.map((log) => (
                  <TableRow key={log.log_id}>
                    <TableCell className="text-xs tabular-nums text-surface-600">{formatDateTime(log.created_at)}</TableCell>
                    <TableCell className="text-sm font-medium">{log.full_name}</TableCell>
                    <TableCell>
                      <Badge variant={log.action.includes('DENIED') || log.action.includes('FAILED') || log.action.includes('INVALID') ? 'danger' : 'outline'}>
                        {log.action}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-surface-600">
                      {log.entity_type}{log.entity_id ? ` #${log.entity_id}` : ''}
                    </TableCell>
                    <TableCell className="text-xs text-surface-700 max-w-xs truncate">{log.reason || '—'}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="sm" onClick={() => setSelected(log)}>
                        <EyeIcon className="h-4 w-4 mr-1" /> Xem diff
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>

          <div className="mt-4 flex items-center justify-between text-sm text-surface-500">
            <span>Trang {page} / {totalPages}</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                <ChevronLeftIcon className="h-4 w-4" /> Trước
              </Button>
              <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                Sau <ChevronRightIcon className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Chi tiết nhật ký #{selected?.log_id} — {selected?.action}</DialogTitle>
          </DialogHeader>
          {selected && (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-2 rounded-lg bg-surface-50 p-3">
                <div>Người thực hiện: <strong>{selected.full_name}</strong></div>
                <div>Thời điểm: <strong className="tabular-nums">{formatDateTime(selected.created_at)}</strong></div>
                <div>Đối tượng: <code className="text-xs">{selected.entity_type} #{selected.entity_id ?? '—'}</code></div>
                <div>Lý do: <span>{selected.reason || '—'}</span></div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <p className="font-semibold text-xs text-surface-500 mb-1">GIÁ TRỊ CŨ (old_value)</p>
                  <pre className="rounded-lg bg-surface-900 text-surface-50 p-3 text-xs overflow-auto max-h-60">
                    {selected.old_value ? JSON.stringify(selected.old_value, null, 2) : 'null'}
                  </pre>
                </div>
                <div>
                  <p className="font-semibold text-xs text-surface-500 mb-1">GIÁ TRỊ MỚI (new_value)</p>
                  <pre className="rounded-lg bg-surface-900 text-surface-50 p-3 text-xs overflow-auto max-h-60">
                    {selected.new_value ? JSON.stringify(selected.new_value, null, 2) : 'null'}
                  </pre>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};
