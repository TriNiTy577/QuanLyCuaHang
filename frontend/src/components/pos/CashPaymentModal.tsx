import { useState, useEffect, useRef } from 'react';
import { CheckIcon } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/Dialog';
import { formatCurrency } from '@/utils/format';

interface CashPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (cashGiven: number) => void;
  total: number;
  initialCash?: string;
  isLoading?: boolean;
}

const QUICK_AMOUNTS = [10000, 20000, 50000, 100000, 200000, 500000];

export const CashPaymentModal = ({
  isOpen, onClose, onConfirm, total, initialCash = '', isLoading = false,
}: CashPaymentModalProps) => {
  const [raw, setRaw] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const given = Number(raw) || 0;
  const balance = given - total;
  const canConfirm = !isLoading && total > 0 && balance >= 0;

  useEffect(() => {
    if (isOpen) setRaw(initialCash);
  }, [isOpen, initialCash]);

  return (
    <Dialog open={isOpen} onOpenChange={open => { if (!open && !isLoading) onClose(); }}>
      <DialogContent className="max-w-sm gap-3 p-5 tabular-nums" hideClose={isLoading}
        onOpenAutoFocus={event => { event.preventDefault(); inputRef.current?.focus(); }}>
        <DialogHeader>
          <DialogTitle>Thanh toán tiền mặt</DialogTitle>
          <DialogDescription className="sr-only">Nhập số tiền đã nhận rồi xác nhận thanh toán.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-primary-50 px-3 py-2">
          <span className="text-sm font-medium">Khách cần trả</span>
          <strong className="text-2xl text-primary-700">{formatCurrency(total)}</strong>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cashInput">Tiền khách đưa</Label>
          <div className="relative">
            <Input ref={inputRef} id="cashInput" type="text" placeholder="0" inputMode="numeric" autoComplete="off"
              disabled={isLoading} value={raw ? given.toLocaleString('vi-VN') : ''}
              onChange={e => setRaw(e.target.value.replace(/\D/g, '').slice(0, 15))}
              onFocus={e => e.target.select()}
              onKeyDown={e => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                if (canConfirm && !e.repeat) onConfirm(given);
              }}
              className="h-11 pr-9 text-right text-lg font-semibold" />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-surface-500">₫</span>
          </div>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {QUICK_AMOUNTS.map(value => (
            <Button key={value} type="button" className="px-1"
              variant={given === value && given !== total ? 'default' : 'outline'}
              onClick={() => setRaw(String(value))} disabled={isLoading}>
              {value / 1000}k
            </Button>
          ))}
          <Button type="button" className="col-span-2" variant={given === total ? 'default' : 'outline'}
            onClick={() => setRaw(String(total))} disabled={isLoading}>Vừa đủ</Button>
        </div>
        <div aria-live="polite" className="flex flex-wrap items-center justify-between gap-1 border-t border-surface-200 pt-3">
          <span className="text-sm font-medium">{balance < 0 ? 'Còn thiếu' : 'Tiền thừa trả khách'}</span>
          <strong className={'text-xl ' + (balance < 0 ? 'text-danger-700' : 'text-success-700')}>
            {formatCurrency(Math.abs(balance))}
          </strong>
        </div>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>Hủy</Button>
          <Button type="button" onClick={() => { if (canConfirm) onConfirm(given); }} disabled={!canConfirm}>
            <CheckIcon size={16} />{isLoading ? 'Đang xử lý…' : 'Xác nhận thanh toán'}
          </Button>
        </DialogFooter>
        <p className="text-center text-xs text-surface-500">Enter xác nhận · Esc đóng</p>
      </DialogContent>
    </Dialog>
  );
};
