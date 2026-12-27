import { Fragment, useState, useMemo } from 'react';
import { SearchIcon, ChevronDownIcon, ChevronUpIcon, AlertTriangleIcon, CheckCircleIcon, ClockIcon, RotateCcwIcon, FilterIcon, HistoryIcon } from 'lucide-react';
import { StockMovementsModal } from '@/components/inventory/StockMovementsModal';
import { useAuthStore } from '@/stores/authStore';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAlerts } from '@/api/sprint3to5';
import { useInventory } from '@/api/inventory';
import type { InventoryItem, InventoryBatch } from '@/types/api';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '@/components/ui/DropdownMenu';

type ExpiryFilter = 'all' | 'near_expiry' | 'expired';

// Client-side expiry computation helper - matching Backend BR-07 (expiry_date <= today => expired)
const getBatchExpiryInfo = (
  batch: InventoryBatch,
  nearExpiryDays = batch.nearExpiryDays ?? 7
): { isExpired: boolean; isNearExpiry: boolean; diffDays: number } => {
  if (!batch.expiryDate) {
    return { isExpired: false, isNearExpiry: false, diffDays: 9999 };
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayStart = today.getTime();
  const expiry = new Date(batch.expiryDate + 'T00:00:00').getTime();
  const diffDays = Math.ceil((expiry - todayStart) / (1000 * 60 * 60 * 24));

  const isExpired = diffDays <= 0;
  const isNearExpiry = !isExpired && diffDays <= Math.max(0, nearExpiryDays);

  return { isExpired, isNearExpiry, diffDays };
};

const ExpiryBadge = ({ batch }: { batch: InventoryBatch }) => {
  const { isExpired, isNearExpiry, diffDays } = getBatchExpiryInfo(batch);

  if (!batch.expiryDate) {
    return (
      <Badge variant="outline" className="bg-success-50 border-success-300 text-success-700">
        <CheckCircleIcon className="h-3 w-3 mr-1" />
        Không HSD
      </Badge>
    );
  }

  if (isExpired) {
    return (
      <Badge variant="danger" className="bg-danger-600 border-danger-700 text-white">
        <AlertTriangleIcon className="h-3 w-3 mr-1" />
        Đã hết hạn ({batch.expiryDate})
      </Badge>
    );
  }

  if (isNearExpiry) {
    return (
      <Badge variant="warning" className="bg-warning-100 border-warning-300 text-warning-800 font-semibold">
        <ClockIcon className="h-3 w-3 mr-1" />
        {batch.expiryDate} (còn {diffDays} ngày)
      </Badge>
    );
  }

  return (
    <Badge variant="outline" className="bg-success-50 border-success-300 text-success-700">
      <CheckCircleIcon className="h-3 w-3 mr-1" />
      {batch.expiryDate} ({diffDays} ngày)
    </Badge>
  );
};

const getBatchRowClass = (batch: InventoryBatch): string => {
  const { isExpired, isNearExpiry } = getBatchExpiryInfo(batch);
  if (isExpired) {
    return 'bg-danger-50/60';
  }
  if (isNearExpiry) {
    return 'bg-warning-50/50';
  }
  return '';
};

const getFilterLabel = (filter: ExpiryFilter): string => {
  switch (filter) {
    case 'near_expiry':
      return 'Cận hạn theo nhóm hàng';
    case 'expired':
      return 'Đã hết hạn';
    default:
      return 'Tất cả';
  }
};

export const InventoryPage = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const [expiryFilter, setExpiryFilter] = useState<ExpiryFilter>('all');
  const pageSize = 50;
  const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set());
  const [historySkuId, setHistorySkuId] = useState<number | null>(null);
  const user = useAuthStore((s) => s.user);
  const canViewMovements = !!user?.roles.some((r) => r === 'OWNER' || r === 'WAREHOUSE');
  const { data: alerts } = useAlerts(canViewMovements);
  const lowStockIds = useMemo(() => new Set(alerts?.low_stock?.map(row => Number(row.sku_id))), [alerts]);

  const { data: inventoryData, isLoading, isError, refetch } = useInventory(searchTerm, page, pageSize);

  const handleReset = () => {
    setSearchTerm('');
    setExpiryFilter('all');
    setPage(1);
    refetch();
  };

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
  };

  const handleFilterChange = (filter: ExpiryFilter) => {
    setExpiryFilter(filter);
    setPage(1);
  };

  const toggleExpand = (skuId: number) => {
    const newExpanded = new Set(expandedRows);
    if (newExpanded.has(skuId)) {
      newExpanded.delete(skuId);
    } else {
      newExpanded.add(skuId);
    }
    setExpandedRows(newExpanded);
  };

  const isExpanded = (skuId: number) => expandedRows.has(skuId);

  // Filter data based on expiry filter (client-side filtering)
  const filteredItems = useMemo(() => {
    if (!inventoryData?.data) return [];
    return inventoryData.data.filter(item => {
      if (expiryFilter === 'all') return true;
      if (expiryFilter === 'expired') {
        return item.batches.some(b => getBatchExpiryInfo(b).isExpired && b.qtyOnHand > 0);
      }
      if (expiryFilter === 'near_expiry') {
        return item.batches.some(b => {
          const info = getBatchExpiryInfo(b);
          return info.isNearExpiry && !info.isExpired && b.qtyOnHand > 0;
        });
      }
      return true;
    });
  }, [inventoryData?.data, expiryFilter]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between mt-2">
        <div>
          <h1 className="text-2xl font-bold text-surface-900">Tồn kho theo lô</h1>
          <p className="text-surface-500">Chọn một mặt hàng để xem chi tiết từng lô và hạn sử dụng.</p>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <CardTitle>Danh sách tồn kho ({filteredItems.length})</CardTitle>
            <div className="flex items-center gap-2">
              <div className="relative w-64">
                <SearchIcon className="absolute left-2.5 top-2.5 h-4 w-4 text-surface-400" />
                <Input
                  aria-label="Tìm trong kho" placeholder="Tên, mã hàng, mã vạch"
                  className="pl-9"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && setPage(1)}
                />
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" className="gap-2">
                    <FilterIcon className="h-4 w-4" />
                    <span>{getFilterLabel(expiryFilter)}</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuItem onClick={() => handleFilterChange('all')} className={expiryFilter === 'all' ? 'bg-primary-50 text-primary-700' : ''}>
                    <CheckCircleIcon className="h-4 w-4 mr-2 text-green-600" />
                    Tất cả
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleFilterChange('near_expiry')} className={expiryFilter === 'near_expiry' ? 'bg-primary-50 text-primary-700' : ''}>
                    <ClockIcon className="h-4 w-4 mr-2 text-amber-600" />
                    Cận hạn theo nhóm hàng
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleFilterChange('expired')} className={expiryFilter === 'expired' ? 'bg-primary-50 text-primary-700' : ''}>
                    <AlertTriangleIcon className="h-4 w-4 mr-2 text-danger-600" />
                    Đã hết hạn
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Button variant="outline" size="icon" onClick={handleReset} title="Đặt lại bộ lọc" aria-label="Đặt lại bộ lọc">
                <RotateCcwIcon className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[60px]">STT</TableHead>
                  <TableHead className="min-w-[120px]">Mã nội bộ</TableHead>
                  <TableHead className="min-w-[120px]">Mã vạch</TableHead>
                  <TableHead>Tên sản phẩm</TableHead>
                  <TableHead className="w-[80px] text-center">ĐVT</TableHead>
                  <TableHead className="w-[100px] text-right">Tổng tồn</TableHead>
                  <TableHead className="w-[100px] text-right">Có sẵn</TableHead>
                  <TableHead className="w-[140px] text-center">Hạn sử dụng</TableHead>
                  <TableHead className="w-[50px] text-center"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell><Skeleton className="h-4 w-12" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-28" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-40" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-16" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-20" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-20" /></TableCell>
                      <TableCell><Skeleton className="h-5 w-28" /></TableCell>
                      <TableCell><Skeleton className="h-8 w-8 ml-auto" /></TableCell>
                    </TableRow>
                  ))
                ) : isError ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center text-destructive py-8">
                      <div className="space-y-2">
                        <p>Đã có lỗi khi tải dữ liệu.</p>
                        <p className="text-sm font-mono text-surface-600">
                          {(() => {
                            const err = (inventoryData as { error?: unknown })?.error ??
                              (() => {
                                try {
                                  return (inventoryData as { fetchStatus?: string; error?: unknown }).error;
                                } catch {
                                  return undefined;
                                }
                              })();
                            const e = err as {
                              response?: { status?: number; data?: { message?: string; code?: string } };
                              message?: string;
                            };
                            if (e?.response) {
                              return `HTTP ${e.response.status}: ${e.response.data?.message ?? e.response.data?.code ?? 'Unknown error'}`;
                            }
                            return e?.message ?? 'Unknown error';
                          })()}
                        </p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : filteredItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center text-surface-500 py-8">
                      Không tìm thấy sản phẩm nào.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredItems.map((item: InventoryItem, index) => {
                    const itemIndex = (page - 1) * pageSize + index + 1;
                    const expanded = isExpanded(item.skuId);
                    const hasExpiry = item.hasExpiry;
                    const hasExpiredBatches = item.batches.some(b => getBatchExpiryInfo(b).isExpired && b.qtyOnHand > 0);
                    const hasNearExpiryBatches = item.batches.some(b => {
                      const info = getBatchExpiryInfo(b);
                      return info.isNearExpiry && !info.isExpired && b.qtyOnHand > 0;
                    });

                    return (
                      <Fragment key={item.skuId}>
                        <TableRow
                          className={expanded ? 'bg-primary-50' : ''}
                          onClick={() => toggleExpand(item.skuId)}
                          style={{ cursor: 'pointer' }}
                        >
                          <TableCell className="text-surface-500 font-mono text-sm">{itemIndex}</TableCell>
                          <TableCell className="font-mono text-sm text-surface-700">{item.internalCode}</TableCell>
                          <TableCell className="font-mono text-sm text-surface-600">{item.barcode ?? '-'}</TableCell>
                          <TableCell className="font-medium text-surface-900">{item.skuName}</TableCell>
                          <TableCell className="text-center text-surface-600">{item.unit}</TableCell>
                          <TableCell className="text-right font-medium text-surface-900">{item.totalQty}</TableCell>
                          <TableCell className="text-right font-medium">
                            {lowStockIds.has(item.skuId) ? (
                              <span className="inline-flex items-center justify-end gap-2 whitespace-nowrap text-danger-700">
                                <span className="rounded bg-danger-50 px-1.5 py-0.5 text-xs font-medium">Tồn thấp</span>{' '}
                                <span className="min-w-[2ch] tabular-nums">{item.availableQty}</span>
                              </span>
                            ) : <span className="text-primary-700">{item.availableQty}</span>}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center justify-center gap-2">
                              {item.totalQty === 0 && <span className="text-xs text-surface-500">Hết hàng</span>}
                              {item.totalQty > 0 && hasExpiry && (
                                <>
                                  {hasExpiredBatches && (
                                    <Badge variant="danger" className="bg-danger-600 border-danger-700 text-white text-xs">
                                      <AlertTriangleIcon className="h-2.5 w-2.5 mr-0.5" />
                                      Hết hạn
                                    </Badge>
                                  )}
                                  {hasNearExpiryBatches && !hasExpiredBatches && (
                                    <Badge variant="warning" className="bg-warning-100 border-warning-300 text-warning-800 font-semibold text-xs">
                                      <ClockIcon className="h-2.5 w-2.5 mr-0.5" />
                                      Cận hạn
                                    </Badge>
                                  )}
                                  {!hasExpiredBatches && !hasNearExpiryBatches && (
                                    <Badge variant="success" className="bg-success-50 border-success-300 text-success-700 text-xs">
                                      <CheckCircleIcon className="h-2.5 w-2.5 mr-0.5" />
                                      Còn hạn
                                    </Badge>
                                  )}
                                </>
                              )}
                              {item.totalQty > 0 && !hasExpiry && (
                                <Badge variant="outline" className="bg-success-50 border-success-300 text-success-700 text-xs">
                                  <CheckCircleIcon className="h-2.5 w-2.5 mr-0.5" />
                                  Không HSD
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-center">
                            <div className="flex items-center justify-end gap-1">
                              {canViewMovements && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  aria-label="Lịch sử biến động tồn" title="Lịch sử biến động tồn"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setHistorySkuId(item.skuId);
                                  }}
                                >
                                  <HistoryIcon className="h-4 w-4 text-primary-600" />
                                </Button>
                              )}
                              {item.batches.length > 0 && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleExpand(item.skuId);
                                  }}
                                  aria-label={expanded ? "Thu gọn lô" : "Xem lô"} aria-expanded={expanded}
                                >
                                  {expanded ? (
                                    <ChevronUpIcon className="h-4 w-4" />
                                  ) : (
                                    <ChevronDownIcon className="h-4 w-4" />
                                  )}
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>

                        {expanded && item.batches.length > 0 && (
                          <TableRow>
                            <TableCell colSpan={9} className="p-0">
                              <div className="bg-surface-50 border-t">
                                <Table>
                                  <TableHeader>
                                    <TableRow className="text-xs text-surface-500">
                                      <TableHead className="w-[60px]"></TableHead>
                                      <TableHead className="min-w-[140px]">Hạn sử dụng</TableHead>
                                      <TableHead className="w-[100px] text-right">Tồn kho</TableHead>
                                      <TableHead className="w-[100px] text-right">Có sẵn</TableHead>
                                      <TableHead className="w-[140px]">Trạng thái</TableHead>
                                      <TableHead></TableHead>
                                    </TableRow>
                                  </TableHeader>
                                  <TableBody>
                                    {item.batches
                                      .slice()
                                      .sort((a, b) => {
                                        // FEFO: null expiry last, then earliest first
                                        if (!a.expiryDate && !b.expiryDate) return 0;
                                        if (!a.expiryDate) return 1;
                                        if (!b.expiryDate) return -1;
                                        return new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime();
                                      })
                                      .map((batch, batchIndex) => (
                                        <TableRow key={batch.batchId} className={`border-t border-surface-200 ${getBatchRowClass(batch)}`}>
                                          <TableCell className="text-surface-500 font-mono text-xs">{batchIndex + 1}</TableCell>
                                          <TableCell className="font-mono text-sm">
                                            {batch.expiryDate ?? 'Không HSD'}
                                          </TableCell>
                                          <TableCell className="text-right text-surface-700">{batch.qtyOnHand}</TableCell>
                                          <TableCell className="text-right font-medium text-primary-600">{batch.availableQty ?? batch.qtyOnHand ?? 0}</TableCell>
                                          <TableCell>
                                            <ExpiryBadge batch={batch} />
                                          </TableCell>
                                          <TableCell></TableCell>
                                        </TableRow>
                                      ))}
                                  </TableBody>
                                </Table>
                              </div>
                            </TableCell>
                          </TableRow>
                        )}
                      </Fragment>
                    );
                  })
                )}
              </TableBody>
            </Table>

            {/* Pagination */}
            {inventoryData && inventoryData.totalPages > 1 && (
              <div className="flex items-center justify-between mt-4 pt-4 border-t">
                <div className="text-sm text-surface-500">
                  Trang {inventoryData.page} / {inventoryData.totalPages} — Tổng {inventoryData.total} sản phẩm
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handlePageChange(inventoryData.page - 1)}
                    disabled={inventoryData.page === 1}
                  >
                    Trước
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handlePageChange(inventoryData.page + 1)}
                    disabled={inventoryData.page === inventoryData.totalPages}
                  >
                    Sau
                  </Button>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <StockMovementsModal skuId={historySkuId} onClose={() => setHistorySkuId(null)} />
    </div>
  );
};