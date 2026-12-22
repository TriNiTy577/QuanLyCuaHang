import { Link } from 'react-router';
import { AlertTriangleIcon, ClockIcon, PackagePlusIcon, RefreshCwIcon, SlidersHorizontalIcon } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/Tabs';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatDate } from '@/utils/format';
import { useAlerts } from '@/api/sprint3to5';

export const AlertsPage = () => {
  const { data, isLoading, refetch } = useAlerts();
  const lowStock = data?.low_stock ?? [];
  const nearExpiry = data?.near_expiry ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-surface-900">Trung tâm cảnh báo kho</h1>
          <p className="text-surface-500">
            Cảnh báo SKU dưới ngưỡng tồn tối thiểu và đợt hàng cận hạn / hết hạn theo nhóm hàng (US-18, G4)
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => refetch()}>
          <RefreshCwIcon className="h-4 w-4 mr-1.5" />
          Làm mới
        </Button>
      </div>

      <Tabs defaultValue="low_stock">
        <TabsList>
          <TabsTrigger value="low_stock">
            Tồn dưới ngưỡng ({lowStock.length})
          </TabsTrigger>
          <TabsTrigger value="near_expiry">
            Cận hạn & Hết hạn ({nearExpiry.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="low_stock" className="mt-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Sản phẩm cần nhập bổ sung</CardTitle>
              <Link to="/goods-receipts/create">
                <Button size="sm">
                  <PackagePlusIcon className="h-4 w-4 mr-1.5" />
                  Lập phiếu nhập kho
                </Button>
              </Link>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Sản phẩm</TableHead>
                    <TableHead>Nhóm hàng</TableHead>
                    <TableHead className="text-right">Tồn khả dụng</TableHead>
                    <TableHead className="text-right">Ngưỡng tối thiểu</TableHead>
                    <TableHead className="text-right">Cần nhập thêm</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    <TableRow><TableCell colSpan={5} className="text-center py-8 text-surface-500">Đang tải...</TableCell></TableRow>
                  ) : lowStock.length === 0 ? (
                    <TableRow><TableCell colSpan={5} className="text-center py-8 text-success-700">Tất cả sản phẩm đều đạt ngưỡng tồn tối thiểu.</TableCell></TableRow>
                  ) : (
                    lowStock.map((it) => (
                      <TableRow key={it.sku_id}>
                        <TableCell>
                          <div className="font-medium text-surface-900">{it.sku_name}</div>
                          <div className="font-mono text-xs text-surface-500">{it.barcode || it.internal_code}</div>
                        </TableCell>
                        <TableCell className="text-sm text-surface-600">{it.category_name}</TableCell>
                        <TableCell className="text-right font-bold text-danger-600 tabular-nums">
                          {it.available_qty} {it.unit}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-surface-700">
                          {it.min_stock_threshold} {it.unit}
                        </TableCell>
                        <TableCell className="text-right font-semibold text-primary-600 tabular-nums">
                          +{it.shortage} {it.unit}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="near_expiry" className="mt-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Đợt hàng sắp hết hạn / đã hết hạn</CardTitle>
              <Link to="/stock-adjustments">
                <Button size="sm" variant="outline">
                  <SlidersHorizontalIcon className="h-4 w-4 mr-1.5" />
                  Đề xuất hủy hàng hết hạn
                </Button>
              </Link>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Sản phẩm</TableHead>
                    <TableHead>Đợt hàng</TableHead>
                    <TableHead>Hạn sử dụng</TableHead>
                    <TableHead className="text-right">Số lượng còn</TableHead>
                    <TableHead>Mức độ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    <TableRow><TableCell colSpan={5} className="text-center py-8 text-surface-500">Đang tải...</TableCell></TableRow>
                  ) : nearExpiry.length === 0 ? (
                    <TableRow><TableCell colSpan={5} className="text-center py-8 text-success-700">Không có đợt hàng nào cận hạn hoặc hết hạn.</TableCell></TableRow>
                  ) : (
                    nearExpiry.map((b) => (
                      <TableRow key={b.batch_id} className={b.severity === 'EXPIRED' ? 'bg-danger-50/50' : 'bg-warning-50/40'}>
                        <TableCell>
                          <div className="font-medium text-surface-900">{b.sku_name}</div>
                          <div className="text-xs text-surface-500">{b.category_name} · {b.barcode || b.internal_code}</div>
                        </TableCell>
                        <TableCell className="font-mono text-xs">#{b.batch_id}</TableCell>
                        <TableCell className="tabular-nums font-medium">{formatDate(b.expiry_date)}</TableCell>
                        <TableCell className="text-right font-bold tabular-nums">{b.qty_on_hand} {b.unit}</TableCell>
                        <TableCell>
                          {b.severity === 'EXPIRED' ? (
                            <Badge variant="danger">
                              <AlertTriangleIcon className="h-3 w-3 mr-1" />
                              Đã hết hạn ({Math.abs(b.days_left)} ngày)
                            </Badge>
                          ) : (
                            <Badge variant="warning">
                              <ClockIcon className="h-3 w-3 mr-1" />
                              Còn {b.days_left} ngày (ngưỡng ≤ {b.near_expiry_days} ngày)
                            </Badge>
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
    </div>
  );
};
