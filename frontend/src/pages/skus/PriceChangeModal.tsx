import { useState, useEffect } from 'react';
import { TagIcon } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { formatCurrency } from '@/utils/format';
import { useChangePrice } from '@/api/sprint3to5';
import { useToast } from '@/components/ui/Toast';
import type { Sku } from '@/types/api';

interface PriceChangeModalProps {
  sku: Sku | null;
  onClose: () => void;
}

export const PriceChangeModal = ({ sku, onClose }: PriceChangeModalProps) => {
  const { toast } = useToast();
  const changePriceMut = useChangePrice();
  const [newPrice, setNewPrice] = useState('');
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (sku) {
      setNewPrice(String(sku.price));
      setReason('');
    }
  }, [sku]);

  if (!sku) return null;

  const numericPrice = parseInt(newPrice, 10);
  const isValid = !isNaN(numericPrice) && numericPrice >= 0 && numericPrice !== sku.price;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid) return;
    try {
      await changePriceMut.mutateAsync({
        skuId: sku.id,
        new_price: numericPrice,
        reason: reason.trim() || 'Cập nhật giá bán lẻ',
      });
      toast({
        title: 'Đã đổi giá thành công',
        description: `Giá mới ${formatCurrency(numericPrice)} đã áp dụng cho POS và tự thêm vào danh sách tem cần in lại`,
        variant: 'success',
      });
      onClose();
    } catch (err: unknown) {
      toast({ title: 'Lỗi đổi giá', description: err instanceof Error ? err.message : 'Không thể đổi giá', variant: 'error' });
    }
  };

  return (
    <Dialog open={!!sku} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <TagIcon className="h-5 w-5 text-primary-600" />
            Đổi giá bán lẻ (US-04)
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-lg bg-surface-50 p-3 text-sm space-y-1">
            <p className="font-semibold text-surface-900">{sku.name}</p>
            <p className="text-surface-600">
              Giá hiện tại: <strong className="tabular-nums">{formatCurrency(sku.price)}</strong>
            </p>
            <p className="text-xs text-surface-500">
              Lưu ý: Đơn đã tạo trước đó giữ nguyên giá cũ (BR-06). Sau khi lưu, SKU tự động xuất hiện trong mục <strong>Tem cần in lại</strong>.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-price">Giá bán mới (VNĐ) *</Label>
            <Input
              id="new-price"
              type="number"
              min={0}
              step={100}
              value={newPrice}
              onChange={(e) => setNewPrice(e.target.value)}
              autoFocus
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="price-reason">Lý do đổi giá</Label>
            <Input
              id="price-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="VD: Điều chỉnh theo giá nhập mới của nhà cung cấp"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Hủy</Button>
            <Button type="submit" disabled={!isValid || changePriceMut.isPending}>
              {changePriceMut.isPending ? 'Đang lưu...' : 'Xác nhận đổi giá'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
