import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2Icon,
  ClockIcon,
  AlertTriangleIcon,
  BanknoteIcon,
  XIcon,
  ExternalLinkIcon,
  PrinterIcon,
} from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/utils/format';
import apiClient, { getBasePath } from '@/api/client';
import { useCancelQrPayment, type QrPaymentInitResponse } from '@/api/sprint3to5';

interface QrPaymentModalProps {
  qrData: QrPaymentInitResponse | null;
  onClose: (keepDraft: boolean) => void;
  onPaid: (paidOrder: { order_id: number; ref_code: string; total_amount: number; bank_txn_id?: string | null }) => void;
  onSwitchToCash: () => void;
  onPrint?: () => void;
}

export const QrPaymentModal = ({
  qrData,
  onClose,
  onPaid,
  onSwitchToCash,
  onPrint,
}: QrPaymentModalProps) => {
  const [qrImgUrl, setQrImgUrl] = useState<string>('');
  const [secondsLeft, setSecondsLeft] = useState<number>(300);
  const [orderStatus, setOrderStatus] = useState<string>('AWAITING_QR');
  const [bankTxnId, setBankTxnId] = useState<string | null>(null);
  const [cancelError, setCancelError] = useState('');
  const cancelQrMut = useCancelQrPayment();

  // Render mã QR ảnh động từ chuỗi qr_content
  useEffect(() => {
    if (!qrData) return;
    setOrderStatus('AWAITING_QR');
    setBankTxnId(null);
    setCancelError('');
    QRCode.toDataURL(qrData.qr_content, { width: 240, margin: 2 })
      .then(setQrImgUrl)
      .catch(() => setQrImgUrl(''));
  }, [qrData]);

  // Đồng hồ đếm ngược 05:00 theo expires_at
  useEffect(() => {
    if (!qrData || orderStatus !== 'AWAITING_QR') return;
    const updateTimer = () => {
      const diff = Math.max(0, Math.floor((new Date(qrData.expires_at).getTime() - Date.now()) / 1000));
      setSecondsLeft(diff);
    };
    updateTimer();
    const t = setInterval(updateTimer, 1000);
    return () => clearInterval(t);
  }, [qrData, orderStatus]);

  // Polling GET /orders/{id} mỗi 1,5 giây để nhận kết quả webhook tự động (≤ 3s, NFR-01)
  useEffect(() => {
    if (!qrData || orderStatus !== 'AWAITING_QR') return;
    let active = true;
    let busy = false;
    const poll = setInterval(async () => {
      if (busy) return;
      busy = true;
      try {
        const { data } = await apiClient.get(`/orders/${qrData.order_id}`);
        if (!active) return;
        if (data.status === 'DRAFT') {
          onClose(true);
        } else if (data.status === 'PAID') {
          setOrderStatus('PAID');
          setBankTxnId(data.payment?.bank_txn_id ?? null);
          onPaid({
            order_id: data.order_id,
            ref_code: data.ref_code,
            total_amount: data.total_amount,
            bank_txn_id: data.payment?.bank_txn_id ?? null,
          });
        } else if (data.status === 'PENDING_REVIEW') {
          setOrderStatus('PENDING_REVIEW');
        } else if (data.status === 'CANCELLED') {
          setOrderStatus('CANCELLED');
        }
      } catch {
        // Thử lại vào chu kỳ kế tiếp.
      } finally {
        busy = false;
      }
    }, 1500);
    return () => { active = false; clearInterval(poll); };
  }, [qrData, orderStatus, onPaid, onClose]);

  if (!qrData) return null;

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');
  const isExpired = secondsLeft === 0 && orderStatus === 'AWAITING_QR';

  const handleCancelAndSwitch = async (switchCash: boolean) => {
    if (cancelQrMut.isPending) return;
    setCancelError('');
    try {
      await cancelQrMut.mutateAsync(qrData.payment_id);
      if (switchCash) {
        onSwitchToCash();
      } else {
        onClose(true);
      }
    } catch {
      setCancelError('Chưa xác nhận được việc hủy QR. Vui lòng kiểm tra trạng thái hoặc thử lại.');
    }
  };

  return (
    <Dialog open={!!qrData} onOpenChange={(open) => { if (!open && orderStatus !== 'AWAITING_QR') onClose(false); }}>
      <DialogContent className="max-w-md" hideClose={orderStatus === 'AWAITING_QR'}>
        <DialogHeader className="text-center">
          <DialogTitle className="text-base font-semibold text-surface-600">
            Thanh toán QR · {qrData.ref_code}
          </DialogTitle>
        </DialogHeader>

        {orderStatus === 'PAID' ? (
          <div className="py-4 text-center space-y-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-success-50 text-success-600">
              <CheckCircle2Icon className="h-10 w-10" />
            </div>
            <div>
              <p className="text-lg font-bold text-success-700">Thanh toán QR thành công!</p>
              <p className="text-2xl font-extrabold text-surface-900 mt-1 tabular-nums">
                {formatCurrency(qrData.amount)}
              </p>
              {bankTxnId && (
                <p className="text-xs text-surface-500 mt-1">
                  Mã giao dịch NH: <strong className="font-mono">{bankTxnId}</strong>
                </p>
              )}
            </div>
            <div className="flex gap-2 justify-center pt-2">
              {onPrint && (
                <Button variant="outline" onClick={onPrint}>
                  <PrinterIcon className="h-4 w-4 mr-1.5" />
                  In hóa đơn
                </Button>
              )}
              <Button onClick={() => onClose(false)}>Đơn mới</Button>
            </div>
          </div>
        ) : orderStatus === 'PENDING_REVIEW' ? (
          <div className="py-4 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-warning-50 text-warning-600">
              <AlertTriangleIcon className="h-8 w-8" />
            </div>
            <div>
              <p className="text-base font-bold text-warning-700">Đơn chuyển trạng thái Chờ xử lý</p>
              <p className="text-sm text-surface-600 mt-1">
                Số tiền chuyển khoản không khớp tổng đơn. Hệ thống tạm giữ tồn và chưa trừ kho. Vui lòng báo Chủ cửa hàng kiểm tra tại mục <strong>Ngoại lệ QR</strong>.
              </p>
            </div>
            <Button className="w-full" onClick={() => onClose(false)}>
              Đã hiểu · Bắt đầu đơn mới
            </Button>
          </div>
        ) : orderStatus === 'CANCELLED' ? (
          <div className="py-4 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-danger-50 text-danger-600">
              <ClockIcon className="h-8 w-8" />
            </div>
            <div>
              <p className="text-base font-bold text-danger-700">Mã QR đã hết hạn</p>
              <p className="text-sm text-surface-600 mt-1">
                Quá thời gian chờ 5 phút. Tồn kho tạm giữ đã được nhả tự động.
              </p>
            </div>
            <Button className="w-full" onClick={() => onClose(false)}>
              Đóng
            </Button>
          </div>
        ) : (
          <div className="space-y-4 text-center">
            <p className="text-3xl font-bold text-primary-600 tabular-nums">
              {formatCurrency(qrData.amount)}
            </p>

            <div className="mx-auto inline-flex flex-col items-center rounded-xl border border-surface-200 bg-white p-3 shadow-sm">
              {isExpired ? <strong>Không tiếp tục quét mã này</strong> : qrImgUrl ? (
                <img src={qrImgUrl} alt="Mã QR thanh toán động" className="h-auto w-52 max-w-full aspect-square" />
              ) : (
                <div className="flex h-auto w-52 max-w-full aspect-square items-center justify-center bg-surface-100 text-xs text-surface-500">
                  Đang tạo mã QR...
                </div>
              )}
              <span className="mt-1 font-mono text-xs text-surface-500">
                Nội dung chuyển khoản · <strong>{qrData.ref_code}</strong>
              </span>
            </div>

            <div className={`text-2xl font-bold font-mono tabular-nums ${secondsLeft < 60 ? 'text-danger-600' : 'text-surface-900'}`}>
              {mins}:{secs}
            </div>

            <div className="rounded-lg border border-amber-200 bg-warning-50 px-3 py-2 text-xs font-medium text-warning-700">
              {isExpired ? 'Đã hết thời gian hiển thị mã. Vui lòng chờ xác nhận.' : 'Đang chờ chuyển khoản. Hàng được giữ trong 5 phút.'}
            </div>

            {isExpired && <p role="status">Đang xác nhận trạng thái cuối với máy chủ…</p>}
            {cancelError && <p role="alert" className="text-sm text-danger-700">{cancelError}</p>}
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <Button
                variant="outline"
                className="text-danger-600 border-danger-200 hover:bg-danger-50"
                disabled={cancelQrMut.isPending}
                onClick={() => handleCancelAndSwitch(false)}
              >
                <XIcon className="h-4 w-4 mr-1" />
                Hủy QR
              </Button>
              <Button
                variant="outline"
                disabled={cancelQrMut.isPending}
                onClick={() => handleCancelAndSwitch(true)}
              >
                <BanknoteIcon className="h-4 w-4 mr-1.5" />
                Đổi sang tiền mặt
              </Button>
            </div>

            <div className="pt-2 border-t border-surface-200">
              <a
                href={`${getBasePath()}/payment-simulator/`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary-600 hover:underline"
              >
                <ExternalLinkIcon className="h-3.5 w-3.5" />
                Mô phỏng chuyển khoản để thử nghiệm
              </a>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
