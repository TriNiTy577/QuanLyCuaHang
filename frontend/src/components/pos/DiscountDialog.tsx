import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { formatCurrency } from '@/utils/format';
import { orderApi, orderQueryKeys } from '@/api/orders';
import { type Order } from '@/types/api';

interface Props {
  order: Order;
  onClose: () => void;
  onSave: (order: Order) => void;
}

export function DiscountDialog({ order, onClose, onSave }: Props) {
  const client = useQueryClient();
  const [text, setText] = useState(String(order.discount || ''));
  const amount = Number(text);
  const valid = /^\d+$/.test(text) && Number.isSafeInteger(amount) && amount < order.subtotal;
  const save = useMutation({
    mutationFn: (value: number) => orderApi.discount(order.id, value, order.total),
    retry: false,
    onSuccess: updated => {
      client.setQueryData(orderQueryKeys.detail(updated.id), updated);
      client.setQueryData(orderQueryKeys.current(), updated);
      void client.invalidateQueries({ queryKey: ['shift-orders'] });
      onSave(updated);
    },
  });
  return (
    <Dialog open onOpenChange={open => { if (!open && !save.isPending) onClose(); }}>
      <DialogContent className="max-w-sm gap-3 p-5" hideClose={save.isPending}>
        <DialogHeader>
          <DialogTitle>Giảm giá đơn hàng</DialogTitle>
          <DialogDescription>Áp dụng cho cả đơn. Khi thay đổi mặt hàng hoặc số lượng, bạn cần nhập lại mức giảm.</DialogDescription>
        </DialogHeader>
        <form className="grid gap-3" onSubmit={event => {
          event.preventDefault();
          if (valid && !save.isPending) save.mutate(amount);
        }}>
          <div className="flex justify-between text-sm">Tạm tính <strong>{formatCurrency(order.subtotal)}</strong></div>
          <label className="text-sm font-medium" htmlFor="discountAmount">Số tiền giảm (đ)</label>
          <Input id="discountAmount" inputMode="numeric" autoFocus value={text} placeholder="Nhập số tiền"
            disabled={save.isPending} onChange={e => { setText(e.target.value); save.reset(); }} />
          {text && !valid && <p role="alert" className="text-sm text-danger-700">Nhập số nguyên từ 0 đến {formatCurrency(order.subtotal - 1)}.</p>}
          {save.isError && <p role="alert" className="text-sm text-danger-700">{save.error.message || 'Chưa lưu được mức giảm.'}</p>}
          <div className="flex justify-between rounded-md bg-primary-50 p-3 text-sm font-semibold text-primary-800">
            Khách cần trả <span>{formatCurrency(valid ? order.subtotal - amount : order.total)}</span>
          </div>
          <div className="flex justify-end gap-2">
            {!!order.discount && <Button type="button" variant="ghost" className="mr-auto" disabled={save.isPending}
              onClick={() => save.mutate(0)}>Bỏ giảm giá</Button>}
            <Button type="button" variant="outline" disabled={save.isPending} onClick={onClose}>Hủy</Button>
            <Button type="submit" disabled={!valid || save.isPending}>Áp dụng</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
