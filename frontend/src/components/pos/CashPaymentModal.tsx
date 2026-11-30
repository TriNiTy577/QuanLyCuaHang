import { useState, useEffect, useRef } from 'react';
import { XIcon, CheckIcon } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/Dialog';
import { formatCurrency } from '@/utils/format';
import { cn } from '@/utils/cn';

interface CashPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (cashGiven: number) => void;
  total: number;
  isLoading?: boolean;
}

const QUICK_AMOUNTS = [
  { label: '10k', value: 10000 },
  { label: '20k', value: 20000 },
  { label: '50k', value: 50000 },
  { label: '100k', value: 100000 },
  { label: '200k', value: 200000 },
  { label: '500k', value: 500000 },
  { label: 'Vừa đủ', value: -1 }, // Special value to indicate exact amount
] as const;

const formatNumberWithSeparator = (value: string): string => {
  const numeric = value.replace(/[^\d]/g, '');
  if (!numeric) return '';
  return Number(numeric).toLocaleString('vi-VN');
};

export const CashPaymentModal = ({
  isOpen,
  onClose,
  onConfirm,
  total,
  isLoading = false,
}: CashPaymentModalProps) => {
  const [cashGivenRaw, setCashGivenRaw] = useState<string>('');
  const [displayedCashGiven, setDisplayedCashGiven] = useState<string>('');
  const inputRef = useRef<HTMLInputElement>(null);

  const cashGivenNumeric = Number(cashGivenRaw.replace(/[^\d]/g, '')) || 0;
  const changeAmount = Math.max(cashGivenNumeric - total, 0);
  const isCashEnough = cashGivenNumeric >= total && total > 0;
  const isExactAmount = cashGivenRaw.trim() === '' ? false : cashGivenNumeric === total;

  // Reset state when modal opens/closes
  useEffect(() => {
    if (isOpen) {
      setCashGivenRaw('');
      setDisplayedCashGiven('');
      // Focus input after modal opens
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isOpen]);

  const handleQuickAmount = (amount: number) => {
    if (amount === -1) {
      // "Vừa đủ" - exact amount
      setCashGivenRaw(total.toString());
      setDisplayedCashGiven(formatNumberWithSeparator(total.toString()));
    } else {
      setCashGivenRaw(amount.toString());
      setDisplayedCashGiven(formatNumberWithSeparator(amount.toString()));
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setCashGivenRaw(raw);
    setDisplayedCashGiven(formatNumberWithSeparator(raw));
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (isCashEnough) {
        onConfirm(cashGivenNumeric);
      }
    }
    if (e.key === 'Escape') {
      onClose();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-sm max-h-[90vh]">
        <DialogHeader className="text-center">
          <DialogTitle className="text-xl">Thanh toán tiền mặt</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Order summary */}
          <div className="space-y-3 p-4 bg-gray-50 rounded-lg">
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-500">Tạm tính</span>
              <span className="text-base font-semibold text-gray-900">{formatCurrency(total)}</span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-primary-50 px-4 py-3 border border-primary-100">
              <span className="text-sm font-medium text-gray-700">Khách cần trả</span>
              <span className="text-2xl font-bold text-primary-600">{formatCurrency(total)}</span>
            </div>
          </div>

          {/* Cash input */}
          <div className="space-y-2">
            <Label htmlFor="cashInput" className="text-sm font-medium text-gray-900">
              Tiền khách đưa
            </Label>
            <div className="relative">
              <Input
                ref={inputRef}
                id="cashInput"
                type="text"
                placeholder="0"
                value={displayedCashGiven}
                onChange={handleInputChange}
                onKeyDown={handleKeyDown}
                className="h-12 text-right text-lg font-semibold pr-10 bg-white border-gray-300 focus:border-primary-600"
                autoComplete="off"
                inputMode="numeric"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-medium text-gray-400">
                đ
              </span>
            </div>
          </div>

          {/* Quick amount buttons */}
          <div className="grid grid-cols-4 gap-2">
            {QUICK_AMOUNTS.map(({ label, value }) => {
              const isActive =
                (value === -1 && isExactAmount) ||
                (value !== -1 && cashGivenNumeric === value);
              return (
                <Button
                  key={label}
                  type="button"
                  variant={isActive ? 'default' : 'outline'}
                  className={cn(
                    'h-10 text-sm font-medium transition-all',
                    isActive && 'bg-primary-600 text-white border-primary-600'
                  )}
                  onClick={() => handleQuickAmount(value)}
                  disabled={isLoading}
                >
                  {label}
                </Button>
              );
            })}
          </div>

          {/* Change amount */}
          <div className="flex items-center justify-between pt-3 border-t border-gray-200">
            <span className="text-sm font-medium text-gray-700">Tiền thừa trả khách</span>
            <span className="text-xl font-bold text-success-600">{formatCurrency(changeAmount)}</span>
          </div>
        </div>

        <DialogFooter className="flex-col sm:flex-row gap-2 w-full pt-4">
          <Button
            type="button"
            variant="outline"
            className="w-full sm:w-auto"
            onClick={onClose}
            disabled={isLoading}
          >
            <XIcon className="h-4 w-4 mr-2" />
            Hủy
          </Button>
          <Button
            type="button"
            className="w-full sm:w-auto"
            onClick={() => isCashEnough && onConfirm(cashGivenNumeric)}
            disabled={!isCashEnough || isLoading}
          >
            {isLoading ? (
              <>
                <span className="animate-spin mr-2">⏳</span>
                Đang xử lý...
              </>
            ) : (
              <>
                <CheckIcon className="h-4 w-4 mr-2" />
                Xác nhận thanh toán
              </>
            )}
          </Button>
        </DialogFooter>

        {/* Keyboard hints */}
        <div className="mt-4 pt-4 border-t border-gray-200 text-center text-xs text-gray-500">
          <kbd className="px-1.5 py-0.5 bg-gray-100 rounded border border-gray-200 font-mono">Enter</kbd>
          <span className="mx-2">Xác nhận</span>
          <kbd className="px-1.5 py-0.5 bg-gray-100 rounded border border-gray-200 font-mono">Esc</kbd>
          <span>Đóng</span>
        </div>
      </DialogContent>
    </Dialog>
  );
};