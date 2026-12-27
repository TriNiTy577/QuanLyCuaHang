import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { useOpenShift } from '@/api/shifts';
import { useShiftStore } from '@/stores/shiftStore';
import { formatCurrency } from '@/utils/format';
import { getErrorMessage } from '@/types/api';

const openShiftSchema = z.object({
  openingCash: z.coerce
    .number()
    .min(0, 'Quỹ đầu ca phải lớn hơn hoặc bằng 0'),
});

type OpenShiftFormValues = z.infer<typeof openShiftSchema>;

interface OpenShiftDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const OpenShiftDialog = ({ open, onOpenChange }: OpenShiftDialogProps) => {
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const { openShift: setStoreShift } = useShiftStore();
  const openShiftMutation = useOpenShift();

  const {
    register,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
    reset,
  } = useForm<OpenShiftFormValues>({
    resolver: zodResolver(openShiftSchema),
    defaultValues: {
      openingCash: 1000000, // 1,000,000 VND default starting cash
    },
  });

  const onSubmit = async (data: OpenShiftFormValues) => {
    setErrorMsg(null);
    try {
      const shift = await openShiftMutation.mutateAsync({
        opening_cash: data.openingCash,
      });
      setStoreShift(shift);
      reset();
      onOpenChange(false);
    } catch (err: any) {
      setErrorMsg(getErrorMessage(err.code) || err.message || 'Không thể mở ca');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Mở ca làm việc mới</DialogTitle>
          <DialogDescription>
            Nhập số tiền mặt có sẵn trong két để bắt đầu ca bán hàng.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 py-2">
          {errorMsg && (
            <div className="p-3 bg-danger-50 text-danger-700 text-sm rounded-md border border-danger-200">
              {errorMsg}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="openingCash">Tiền mặt đầu ca (VNĐ) *</Label>
            <Input
              id="openingCash"
              type="number"
              step="1000"
              {...register('openingCash')}
            />
            {errors.openingCash && (
              <p className="text-sm text-danger-600">{errors.openingCash.message}</p>
            )}
            <div className="grid grid-cols-3 gap-2">
              {[500000, 1000000, 2000000].map(amount => (
                <Button key={amount} type="button" size="sm" variant="outline" className="px-1"
                  onClick={() => setValue('openingCash', amount, { shouldValidate: true, shouldDirty: true })}>
                  {formatCurrency(amount)}
                </Button>
              ))}
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={() => onOpenChange(false)}
            >
              Hủy
            </Button>
            <Button type="submit" className="flex-1" disabled={isSubmitting}>
              {isSubmitting ? 'Đang mở ca...' : 'Xác nhận mở ca'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
