import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { PlusIcon, SearchIcon, RotateCcwIcon, Edit2Icon, UploadIcon, TagIcon } from 'lucide-react';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { Input } from '@/components/ui/Input';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';
import { useSkus } from '@/api/skus';
import { useCategories } from '@/api/categories';
import { useAuthStore } from '@/stores/authStore';
import { canWrite } from '@/utils/permissions';
import type { Sku, Category, SkuStatus } from '@/types/api';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatCurrency } from '@/utils/format';
import { SkuFormModal } from './SkuFormModal';
import { PriceChangeModal } from './PriceChangeModal';
import { Link } from 'react-router';

export const SkusPage = () => {
  const { user } = useAuthStore();
  const roles = user?.roles ?? [];
  const isOwner = canWrite(roles, 'skus');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [selectedStatus, setSelectedStatus] = useState<string>('');
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingSku, setEditingSku] = useState<Sku | null>(null);
  const [pricingSku, setPricingSku] = useState<Sku | null>(null);

  const { data: categories } = useCategories();
  const {
    data: skusData,
    isLoading,
    isError,
    refetch
  } = useSkus({
    q: searchTerm || undefined,
    category_id: selectedCategory ? Number(selectedCategory) : undefined,
    status: selectedStatus as 'ACTIVE' | 'DISCONTINUED' | undefined,
    page,
    size: pageSize,
  });

  const handleReset = () => {
    setSearchTerm('');
    setSelectedCategory('');
    setSelectedStatus('');
    setPage(1);
    refetch();
  };

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
  };

  const handleCreateClick = () => {
    setEditingSku(null);
    setIsFormModalOpen(true);
  };

  const handleEditClick = (sku: Sku) => {
    setEditingSku(sku);
    setIsFormModalOpen(true);
  };

  const handleModalClose = () => {
    setIsFormModalOpen(false);
    setEditingSku(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-surface-900">Quản lý sản phẩm</h1>
          <p className="text-surface-500">Danh sách SKU cửa hàng</p>
        </div>
        {isOwner && (
          <div className="flex items-center gap-2">
            <Link to="/skus/import">
              <Button variant="outline">
                <UploadIcon className="h-4 w-4 mr-2" />
                Nhập CSV
              </Button>
            </Link>
            <Button onClick={handleCreateClick}>
              <PlusIcon className="h-4 w-4 mr-2" />
              Thêm sản phẩm
            </Button>
          </div>
        )}
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <CardTitle>Danh sách sản phẩm ({skusData?.total || 0})</CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <SearchIcon className="absolute left-2.5 top-2.5 h-4 w-4 text-surface-400" />
                <Input
                  placeholder="Tìm theo mã, tên, mã vạch..."
                  className="w-64 pl-9"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && setPage(1)}
                />
              </div>
              <Select value={selectedCategory} onValueChange={(v) => setSelectedCategory(v ? String(Number(v)) : '')}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="Tất cả danh mục" />
                  <SelectContent>
                    <SelectItem value="">Tất cả danh mục</SelectItem>
                    {categories?.map((cat: Category) => (
                      <SelectItem key={cat.id} value={String(cat.id)}>{cat.name}</SelectItem>
                    ))}
                  </SelectContent>
                </SelectTrigger>
              </Select>
              <Select value={selectedStatus} onValueChange={(v) => setSelectedStatus(v as SkuStatus | '')}>
                <SelectTrigger className="w-[150px]">
                  <SelectValue placeholder="Tất cả trạng thái" />
                  <SelectContent>
                    <SelectItem value="">Tất cả trạng thái</SelectItem>
                    <SelectItem value="ACTIVE">Đang bán</SelectItem>
                    <SelectItem value="DISCONTINUED">Ngừng bán</SelectItem>
                  </SelectContent>
                </SelectTrigger>
              </Select>
              <Button variant="outline" size="icon" onClick={handleReset} title="Làm mới">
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
                  <TableHead className="min-w-[140px] whitespace-nowrap">Mã hàng / Barcode</TableHead>
                  <TableHead className="min-w-[200px] whitespace-nowrap">Tên sản phẩm</TableHead>
                  <TableHead className="min-w-[160px] whitespace-nowrap">Danh mục</TableHead>
                  <TableHead className="w-[80px] whitespace-nowrap">ĐVT</TableHead>
                  <TableHead className="text-right w-[130px] whitespace-nowrap">Giá bán</TableHead>
                  <TableHead className="text-right w-[100px] whitespace-nowrap">Tồn kho</TableHead>
                  <TableHead className="w-[120px] whitespace-nowrap">Trạng thái</TableHead>
                  {isOwner && <TableHead className="text-right w-[100px] whitespace-nowrap">Thao tác</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell><Skeleton className="h-6 w-28" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-40" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-28" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-12" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-20 ml-auto" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-16 ml-auto" /></TableCell>
                      <TableCell><Skeleton className="h-5 w-24" /></TableCell>
                      {isOwner && <TableCell><Skeleton className="h-8 w-16 ml-auto" /></TableCell>}
                    </TableRow>
                  ))
                ) : isError ? (
                  <TableRow>
                    <TableCell colSpan={isOwner ? 8 : 7} className="text-center text-destructive py-8">
                      Đã có lỗi khi tải dữ liệu. Vui lòng thử lại.
                    </TableCell>
                  </TableRow>
                ) : skusData?.data.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={isOwner ? 8 : 7} className="text-center text-surface-500 py-8">
                      Không tìm thấy sản phẩm nào.
                    </TableCell>
                  </TableRow>
                ) : (
                  skusData!.data.map((sku: Sku) => (
                    <TableRow key={sku.id}>
                      <TableCell>
                        {sku.barcode ? (
                          <div className="flex flex-col">
                            <span className="font-mono text-sm font-medium text-surface-900">{sku.barcode}</span>
                            <span className="font-mono text-xs text-surface-500">{sku.internalCode}</span>
                          </div>
                        ) : (
                          <div className="flex flex-col">
                            <span className="font-mono text-sm font-medium text-primary-600">{sku.internalCode}</span>
                            <span className="text-[10px] text-surface-400">Mã nội bộ</span>
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium text-surface-900">{sku.name}</span>
                          {sku.hasExpiry && (
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-amber-300 bg-amber-50 text-amber-700 whitespace-nowrap">
                              HSD
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-surface-600">{sku.categoryName}</TableCell>
                      <TableCell className="text-sm">{sku.unit}</TableCell>
                      <TableCell className="text-right font-medium text-surface-700">{formatCurrency(sku.price)}</TableCell>
                      <TableCell className="text-right font-medium">
                        {sku.currentStock > 0 ? (
                          <span className={sku.currentStock <= (sku as any).minStock ? 'text-warning-600' : 'text-success-600'}>
                            {sku.currentStock}
                          </span>
                        ) : (
                          <span className="text-destructive">0</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={sku.status === 'ACTIVE' ? 'success' : 'danger'} className="whitespace-nowrap">
                          {sku.status === 'ACTIVE' ? 'Đang bán' : 'Ngừng bán'}
                        </Badge>
                      </TableCell>
                      {isOwner && (
                        <TableCell className="text-right space-x-1">
                          <Button variant="ghost" size="sm" onClick={() => setPricingSku(sku)}>
                            <TagIcon className="h-4 w-4 mr-1 text-primary-600" />
                            Đổi giá
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => handleEditClick(sku)}>
                            <Edit2Icon className="h-4 w-4 mr-1" />
                            Sửa
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pagination */}
          {skusData && skusData.totalPages > 1 && (
            <div className="flex items-center justify-between mt-4 pt-4 border-t">
              <div className="text-sm text-surface-500">
                Trang {skusData.page} / {skusData.totalPages} — Tổng {skusData.total} sản phẩm
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePageChange(skusData.page - 1)}
                  disabled={skusData.page === 1}
                >
                  Trước
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePageChange(skusData.page + 1)}
                  disabled={skusData.page === skusData.totalPages}
                >
                  Sau
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Sku Form Modal */}
      <SkuFormModal
        isOpen={isFormModalOpen}
        onClose={handleModalClose}
        sku={editingSku}
      />

      <PriceChangeModal
        sku={pricingSku}
        onClose={() => setPricingSku(null)}
      />
    </div>
  );
};