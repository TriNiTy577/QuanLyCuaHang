import { useState } from 'react';
import { PrinterIcon, CheckCircle2Icon, TagIcon } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatCurrency, formatDateTime } from '@/utils/format';
import { useAuthStore } from '@/stores/authStore';
import { useToast } from '@/components/ui/Toast';
import {
  useLabelReprints,
  useExportLabels,
  useConfirmLabelReplaced,
  type LabelReprintItem,
} from '@/api/sprint3to5';

export const LabelReprintsPage = () => {
  const { user } = useAuthStore();
  const { toast } = useToast();
  const isOwner = !!user?.roles.includes('OWNER');
  const isWarehouse = !!user?.roles.includes('WAREHOUSE');

  const [filter, setFilter] = useState<'UNCONFIRMED' | 'CONFIRMED' | ''>('UNCONFIRMED');
  const [printItems, setPrintItems] = useState<LabelReprintItem[]>([]);

  const { data, isLoading } = useLabelReprints(filter);
  const exportMut = useExportLabels();
  const confirmMut = useConfirmLabelReplaced();

  const items = data?.items ?? [];

  const handleExportAndPrint = async () => {
    try {
      const res = await exportMut.mutateAsync(undefined);
      if (res.items.length === 0) {
        toast({ title: 'Không có tem mới', description: 'Tất cả tem đổi giá đã được xác nhận thay', variant: 'info' });
        return;
      }
      setPrintItems(res.items);
      toast({ title: 'Đã xuất danh sách tem', description: `Sẵn sàng in ${res.exported_count} tem giá mới`, variant: 'success' });
      setTimeout(() => window.print(), 150);
    } catch (err: unknown) {
      toast({ title: 'Lỗi', description: err instanceof Error ? err.message : 'Không thể xuất tem', variant: 'error' });
    }
  };

  const handleConfirmReplaced = async (id: number, skuName: string) => {
    try {
      await confirmMut.mutateAsync(id);
      toast({ title: 'Đã xác nhận thay tem', description: `SKU "${skuName}" đã rời danh sách tem chưa thay`, variant: 'success' });
    } catch (err: unknown) {
      toast({ title: 'Lỗi', description: err instanceof Error ? err.message : 'Thao tác thất bại', variant: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-surface-900">Tem giá cần in lại & thay trên kệ</h1>
          <p className="text-surface-500">
            Đồng bộ giá kệ khớp 100% giá POS sau khi đổi giá (US-04, US-05, G5)
          </p>
        </div>
        {isOwner && (
          <Button onClick={handleExportAndPrint} disabled={exportMut.isPending || (data?.unconfirmed_count ?? 0) === 0}>
            <PrinterIcon className="h-4 w-4 mr-2" />
            Xuất & In tem ({data?.unconfirmed_count ?? 0})
          </Button>
        )}
      </div>

      <div className="no-print">
        <Tabs value={filter} onValueChange={(v) => setFilter(v as 'UNCONFIRMED' | 'CONFIRMED' | '')}>
          <TabsList>
            <TabsTrigger value="UNCONFIRMED">Tem chưa thay ({data?.unconfirmed_count ?? 0})</TabsTrigger>
            <TabsTrigger value="CONFIRMED">Đã xác nhận thay</TabsTrigger>
            <TabsTrigger value="">Tất cả lịch sử đổi giá</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <Card className="no-print">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <TagIcon className="h-4 w-4 text-primary-600" />
            Danh sách tem giá ({items.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Sản phẩm</TableHead>
                <TableHead className="text-right">Giá cũ</TableHead>
                <TableHead className="text-right">Giá mới</TableHead>
                <TableHead>Đổi lúc</TableHead>
                <TableHead>Trạng thái tem</TableHead>
                {isWarehouse && <TableHead className="text-right">Thao tác kho</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={isWarehouse ? 6 : 5} className="text-center py-8 text-surface-500">Đang tải...</TableCell></TableRow>
              ) : items.length === 0 ? (
                <TableRow><TableCell colSpan={isWarehouse ? 6 : 5} className="text-center py-8 text-surface-500">Không có tem nào trong mục này.</TableCell></TableRow>
              ) : (
                items.map((it) => (
                  <TableRow key={it.price_change_id}>
                    <TableCell>
                      <div className="font-medium text-surface-900">{it.sku_name}</div>
                      <div className="font-mono text-xs text-surface-500">
                        {it.barcode || it.internal_code} · ĐVT: {it.unit}
                      </div>
                    </TableCell>
                    <TableCell className="text-right line-through text-surface-400 tabular-nums">
                      {formatCurrency(it.old_price)}
                    </TableCell>
                    <TableCell className="text-right font-bold text-primary-600 tabular-nums">
                      {formatCurrency(it.new_price)}
                    </TableCell>
                    <TableCell className="text-xs text-surface-600">
                      <div>{formatDateTime(it.changed_at)}</div>
                      <div className="text-surface-400">{it.changed_by_name}</div>
                    </TableCell>
                    <TableCell>
                      {it.label_status === 'PENDING' && <Badge variant="warning">Chờ in tem</Badge>}
                      {it.label_status === 'EXPORTED' && <Badge variant="outline" className="bg-primary-50 text-primary-700 border-primary-200">Đã xuất in · Chờ thay kệ</Badge>}
                      {it.label_status === 'CONFIRMED' && (
                        <div>
                          <Badge variant="success">Đã thay trên kệ</Badge>
                          <div className="text-[11px] text-surface-400 mt-0.5">
                            {it.confirmed_by_name} · {it.confirmed_at ? formatDateTime(it.confirmed_at) : ''}
                          </div>
                        </div>
                      )}
                    </TableCell>
                    {isWarehouse && (
                      <TableCell className="text-right">
                        {it.label_status !== 'CONFIRMED' && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={confirmMut.isPending}
                            onClick={() => handleConfirmReplaced(it.price_change_id, it.sku_name)}
                          >
                            <CheckCircle2Icon className="h-3.5 w-3.5 mr-1 text-success-600" />
                            Đã thay tem
                          </Button>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Lưới tem giá dành riêng cho in ấn (@media print) */}
      <div className="hidden print:block print-area">
        <h2 className="text-center font-bold text-base mb-4">DANH SÁCH TEM GIÁ KỆ MỚI — TAPHOA</h2>
        <div className="grid grid-cols-3 gap-3">
          {(printItems.length > 0 ? printItems : items).map((it) => (
            <div key={it.price_change_id} className="border-2 border-black p-3 rounded text-center space-y-1">
              <div className="font-bold text-sm leading-tight">{it.sku_name}</div>
              <div className="text-2xl font-extrabold tabular-nums">{formatCurrency(it.new_price)}</div>
              <div className="text-[11px] font-mono">
                {it.barcode || it.internal_code} · /{it.unit}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
