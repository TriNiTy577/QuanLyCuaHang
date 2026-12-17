import { useState } from 'react';
import { AlertTriangleIcon, CheckCircle2Icon, XCircleIcon, RefreshCwIcon, ExternalLinkIcon } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/Tabs';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/Dialog';
import { formatCurrency, formatDateTime } from '@/utils/format';
import { getBasePath } from '@/api/client';
import { useToast } from '@/components/ui/Toast';
import {
  useQrExceptions,
  useManualConfirmQr,
  useCancelPendingOrder,
  useResolveWebhookEvent,
  type PendingReviewOrder,
  type UnmatchedWebhookEvent,
} from '@/api/sprint3to5';

export const QrExceptionsPage = () => {
  const { toast } = useToast();
  const { data, isLoading, refetch } = useQrExceptions();
  const manualConfirmMut = useManualConfirmQr();
  const cancelOrderMut = useCancelPendingOrder();
  const resolveEventMut = useResolveWebhookEvent();

  const [manualTarget, setManualTarget] = useState<PendingReviewOrder | null>(null);
  const [bankTxnId, setBankTxnId] = useState('');
  const [manualNote, setManualNote] = useState('');

  const [cancelTarget, setCancelTarget] = useState<PendingReviewOrder | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const [resolveTarget, setResolveTarget] = useState<UnmatchedWebhookEvent | null>(null);
  const [resolveNote, setResolveNote] = useState('');

  const pendingOrders = data?.pending_review_orders ?? [];
  const unmatchedEvents = data?.unmatched_events ?? [];

  const handleManualConfirm = async () => {
    if (!manualTarget?.payment_id || !bankTxnId.trim()) return;
    try {
      await manualConfirmMut.mutateAsync({
        paymentId: manualTarget.payment_id,
        bank_txn_id: bankTxnId.trim(),
        note: manualNote.trim(),
      });
      toast({ title: 'Đã xác nhận thủ công', description: `Đơn ${manualTarget.ref_code} đã đóng và trừ tồn FEFO`, variant: 'success' });
      setManualTarget(null);
      setBankTxnId('');
      setManualNote('');
    } catch (err: unknown) {
      toast({ title: 'Lỗi', description: err instanceof Error ? err.message : 'Xác nhận thất bại', variant: 'error' });
    }
  };

  const handleCancelPending = async () => {
    if (!cancelTarget) return;
    try {
      await cancelOrderMut.mutateAsync({
        orderId: cancelTarget.order_id,
        reason: cancelReason.trim() || 'Hủy đơn Chờ xử lý sai số tiền',
      });
      toast({ title: 'Đã hủy đơn', description: `Đơn ${cancelTarget.ref_code} đã hủy và nhả tồn tạm giữ`, variant: 'success' });
      setCancelTarget(null);
      setCancelReason('');
    } catch (err: unknown) {
      toast({ title: 'Lỗi', description: err instanceof Error ? err.message : 'Hủy đơn thất bại', variant: 'error' });
    }
  };

  const handleResolveEvent = async () => {
    if (!resolveTarget || !resolveNote.trim()) return;
    try {
      await resolveEventMut.mutateAsync({ eventId: resolveTarget.event_id, note: resolveNote.trim() });
      toast({ title: 'Đã đánh dấu xử lý', description: `Đã ghi nhận xử lý giao dịch ${resolveTarget.bank_txn_id}`, variant: 'success' });
      setResolveTarget(null);
      setResolveNote('');
    } catch (err: unknown) {
      toast({ title: 'Lỗi', description: err instanceof Error ? err.message : 'Thao tác thất bại', variant: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-surface-900">Xử lý ngoại lệ thanh toán QR</h1>
          <p className="text-surface-500">Xác nhận thủ công theo sao kê, hủy đơn sai số tiền và đối chiếu tiền về chưa khớp (US-12, US-13)</p>
        </div>
        <div className="flex items-center gap-2">
          <a href={`${getBasePath()}/payment-simulator/`} target="_blank" rel="noreferrer">
            <Button variant="outline" size="sm">
              <ExternalLinkIcon className="h-4 w-4 mr-1.5" />
              Giả lập Webhook
            </Button>
          </a>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            <RefreshCwIcon className="h-4 w-4 mr-1.5" />
            Làm mới
          </Button>
        </div>
      </div>

      <Tabs defaultValue="orders">
        <TabsList>
          <TabsTrigger value="orders">
            Đơn Chờ xử lý / Đang chờ QR ({pendingOrders.length})
          </TabsTrigger>
          <TabsTrigger value="events">
            Tiền về chưa khớp đơn ({unmatchedEvents.filter((e) => !e.resolved_at).length} chưa xử lý)
          </TabsTrigger>
        </TabsList>

        <TabsContent value="orders" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Danh sách đơn QR cần theo dõi / xử lý</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Mã đơn</TableHead>
                    <TableHead>Thu ngân</TableHead>
                    <TableHead className="text-right">Tiền đơn</TableHead>
                    <TableHead className="text-right">Tiền nhận (Webhook)</TableHead>
                    <TableHead>Trạng thái</TableHead>
                    <TableHead>Thời gian</TableHead>
                    <TableHead className="text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    <TableRow><TableCell colSpan={7} className="text-center py-8 text-surface-500">Đang tải...</TableCell></TableRow>
                  ) : pendingOrders.length === 0 ? (
                    <TableRow><TableCell colSpan={7} className="text-center py-8 text-surface-500">Không có đơn QR nào đang chờ xử lý.</TableCell></TableRow>
                  ) : (
                    pendingOrders.map((o) => (
                      <TableRow key={o.order_id}>
                        <TableCell className="font-mono font-semibold">{o.ref_code}</TableCell>
                        <TableCell>{o.cashier_name}</TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">{formatCurrency(o.total_amount)}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {o.received_amount !== null ? (
                            <span className="font-bold text-danger-600">{formatCurrency(o.received_amount)}</span>
                          ) : '—'}
                        </TableCell>
                        <TableCell>
                          {o.status === 'PENDING_REVIEW' ? (
                            <Badge variant="danger"><AlertTriangleIcon className="h-3 w-3 mr-1" /> Chờ xử lý (sai tiền)</Badge>
                          ) : (
                            <Badge variant="warning">Đang chờ QR</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-surface-500 tabular-nums">{formatDateTime(o.created_at)}</TableCell>
                        <TableCell className="text-right space-x-2">
                          {o.payment_id && (
                            <Button
                              size="sm"
                              onClick={() => {
                                setManualTarget(o);
                                setBankTxnId(o.webhook_bank_txn_id ?? '');
                                setManualNote('');
                              }}
                            >
                              <CheckCircle2Icon className="h-3.5 w-3.5 mr-1" />
                              Xác nhận thủ công
                            </Button>
                          )}
                          {o.status === 'PENDING_REVIEW' && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-danger-600 border-danger-200 hover:bg-danger-50"
                              onClick={() => {
                                setCancelTarget(o);
                                setCancelReason('');
                              }}
                            >
                              <XCircleIcon className="h-3.5 w-3.5 mr-1" />
                              Hủy đơn
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="events" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Lịch sử tiền về chưa khớp đơn / đến muộn (BR-05)</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Mã GD NH</TableHead>
                    <TableHead>Nội dung / Mã đơn</TableHead>
                    <TableHead className="text-right">Số tiền</TableHead>
                    <TableHead>Phân loại</TableHead>
                    <TableHead>Thời điểm nhận</TableHead>
                    <TableHead>Tình trạng xử lý</TableHead>
                    <TableHead className="text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {unmatchedEvents.length === 0 ? (
                    <TableRow><TableCell colSpan={7} className="text-center py-8 text-surface-500">Không có giao dịch bất thường nào.</TableCell></TableRow>
                  ) : (
                    unmatchedEvents.map((ev) => (
                      <TableRow key={ev.event_id}>
                        <TableCell className="font-mono text-xs font-semibold">{ev.bank_txn_id}</TableCell>
                        <TableCell className="font-mono text-xs">{ev.order_ref_received || '—'}</TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">{formatCurrency(ev.amount)}</TableCell>
                        <TableCell>
                          <Badge variant={ev.match_status === 'AMOUNT_MISMATCH' ? 'danger' : 'warning'}>
                            {ev.match_status === 'LATE' ? 'Đến muộn' : ev.match_status === 'UNMATCHED' ? 'Không khớp đơn' : 'Sai số tiền'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-surface-500 tabular-nums">{formatDateTime(ev.received_at)}</TableCell>
                        <TableCell className="text-xs">
                          {ev.resolved_at ? (
                            <div>
                              <Badge variant="success">Đã xử lý</Badge>
                              <p className="text-surface-500 mt-0.5">{ev.resolved_by_name}: {ev.resolution_note}</p>
                            </div>
                          ) : (
                            <Badge variant="outline">Chưa xử lý</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          {!ev.resolved_at && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setResolveTarget(ev);
                                setResolveNote('');
                              }}
                            >
                              Đánh dấu đã xử lý
                            </Button>
                          )}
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

      {/* Modal Xác nhận thanh toán QR thủ công (US-13) */}
      <Dialog open={!!manualTarget} onOpenChange={(o) => !o && setManualTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Xác nhận thanh toán QR thủ công ({manualTarget?.ref_code})</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="rounded-lg bg-surface-50 p-3 text-sm space-y-1">
              <p>Tổng tiền đơn: <strong className="tabular-nums">{formatCurrency(manualTarget?.total_amount ?? 0)}</strong></p>
              <p className="text-xs text-surface-500">
                Xác nhận sẽ chuyển đơn sang Đã thanh toán, trừ tồn theo FEFO và ghi nhật ký kiểm toán.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="manual-txn">Mã giao dịch trong sao kê ngân hàng *</Label>
              <Input
                id="manual-txn"
                value={bankTxnId}
                onChange={(e) => setBankTxnId(e.target.value)}
                placeholder="VD: FT261207123456"
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="manual-note">Ghi chú đối chiếu</Label>
              <Input
                id="manual-note"
                value={manualNote}
                onChange={(e) => setManualNote(e.target.value)}
                placeholder="VD: Đã kiểm tra tiền về đủ trên app ngân hàng"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setManualTarget(null)}>Hủy</Button>
            <Button
              disabled={!bankTxnId.trim() || manualConfirmMut.isPending}
              onClick={handleManualConfirm}
            >
              {manualConfirmMut.isPending ? 'Đang xử lý...' : 'Xác nhận đã nhận tiền'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Hủy đơn Chờ xử lý (US-12) */}
      <Dialog open={!!cancelTarget} onOpenChange={(o) => !o && setCancelTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Hủy đơn Chờ xử lý ({cancelTarget?.ref_code})?</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-surface-600">
              Hủy đơn sẽ nhả toàn bộ tồn kho đang tạm giữ và ghi nhật ký thao tác.
            </p>
            <div className="space-y-1.5">
              <Label htmlFor="cancel-reason">Lý do hủy đơn</Label>
              <Input
                id="cancel-reason"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="VD: Khách chuyển thiếu tiền và chọn hoàn tiền ngoài"
                autoFocus
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelTarget(null)}>Quay lại</Button>
            <Button variant="destructive" disabled={cancelOrderMut.isPending} onClick={handleCancelPending}>
              {cancelOrderMut.isPending ? 'Đang hủy...' : 'Xác nhận hủy đơn'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Đánh dấu đã xử lý tiền chưa khớp */}
      <Dialog open={!!resolveTarget} onOpenChange={(o) => !o && setResolveTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Xử lý tiền về chưa khớp ({resolveTarget?.bank_txn_id})</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-surface-600">
              Số tiền: <strong className="tabular-nums">{formatCurrency(resolveTarget?.amount ?? 0)}</strong>
            </p>
            <div className="space-y-1.5">
              <Label htmlFor="resolve-note">Ghi chú phương án xử lý *</Label>
              <Input
                id="resolve-note"
                value={resolveNote}
                onChange={(e) => setResolveNote(e.target.value)}
                placeholder="VD: Đã hoàn tiền mặt cho khách / Đã tạo lại đơn mới"
                autoFocus
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResolveTarget(null)}>Hủy</Button>
            <Button disabled={!resolveNote.trim() || resolveEventMut.isPending} onClick={handleResolveEvent}>
              Lưu xử lý
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
