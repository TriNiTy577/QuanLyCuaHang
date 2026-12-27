import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { PlusIcon, Edit2Icon, RotateCcwIcon, SearchIcon } from 'lucide-react';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { Input } from '@/components/ui/Input';
import { useCategories } from '@/api/categories';
import { CategoryFormModal } from './CategoryFormModal';
import { useAuthStore } from '@/stores/authStore';
import { canWrite } from '@/utils/permissions';
import type { Category } from '@/types/api';
import { Skeleton } from '@/components/ui/Skeleton';

const normalizeText = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();

export const CategoriesPage = () => {
  const { user } = useAuthStore();
  const roles = user?.roles ?? [];
  const isOwner = canWrite(roles, 'categories');
  const { data: categories, isLoading, isError, refetch } = useCategories();

  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);

  const filteredCategories = useMemo(() => {
    const list = Array.isArray(categories) ? categories : [];
    const keyword = normalizeText(searchTerm);
    if (!keyword) return list;
    return list.filter((cat) => normalizeText(cat.name ?? '').includes(keyword));
  }, [categories, searchTerm]);

  const handleCreate = () => {
    setEditingCategory(null);
    setIsModalOpen(true);
  };

  const handleEdit = (category: Category) => {
    setEditingCategory(category);
    setIsModalOpen(true);
  };

  const handleReset = () => {
    setSearchTerm('');
    refetch();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-surface-900">Quản lý nhóm hàng</h1>
          <p className="text-surface-500">Thiết lập nhóm sản phẩm và chính sách tồn kho, HSD mặc định</p>
        </div>
        {isOwner && (
          <Button onClick={handleCreate} className="whitespace-nowrap">
            <PlusIcon className="h-4 w-4 mr-2" />
            Thêm nhóm hàng
          </Button>
        )}
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <CardTitle>Danh sách nhóm hàng ({filteredCategories.length})</CardTitle>
            <div className="flex items-center gap-2">
              <div className="relative">
                <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-surface-400 pointer-events-none" />
                <Input
                  placeholder="Tìm theo tên..."
                  className="w-64 pl-9"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
              <Button variant="outline" size="icon" onClick={handleReset} title="Đặt lại bộ lọc" aria-label="Đặt lại bộ lọc">
                <RotateCcwIcon className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-surface-50">
                  <TableHead className="w-[80px] whitespace-nowrap">ID</TableHead>
                  <TableHead className="min-w-[200px] whitespace-nowrap">Tên nhóm hàng</TableHead>
                  <TableHead className="text-right whitespace-nowrap">Tồn tối thiểu mặc định</TableHead>
                  <TableHead className="text-right whitespace-nowrap">Báo trước khi hết hạn (ngày)</TableHead>
                  {isOwner && <TableHead className="text-right whitespace-nowrap">Thao tác</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell><Skeleton className="h-4 w-8" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-32" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-12 ml-auto" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-12 ml-auto" /></TableCell>
                      {isOwner && <TableCell><Skeleton className="h-8 w-16 ml-auto" /></TableCell>}
                    </TableRow>
                  ))
                ) : isError ? (
                  <TableRow>
                    <TableCell colSpan={isOwner ? 5 : 4} className="text-center text-danger-600 py-8">
                      Đã có lỗi khi tải dữ liệu. Vui lòng thử lại.
                    </TableCell>
                  </TableRow>
                ) : filteredCategories.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={isOwner ? 5 : 4} className="text-center text-surface-500 py-8">
                      Không tìm thấy nhóm hàng nào.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredCategories.map((category) => (
                    <TableRow key={category.id}>
                      <TableCell className="font-mono text-xs text-surface-500">{category.id}</TableCell>
                      <TableCell className="font-medium text-surface-900">{category.name}</TableCell>
                      <TableCell className="text-right">{category.minStockDefault ?? 0}</TableCell>
                      <TableCell className="text-right">{category.nearExpiryDays ?? 0}</TableCell>
                      {isOwner && (
                        <TableCell className="text-right whitespace-nowrap">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleEdit(category)}
                            className="whitespace-nowrap"
                          >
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
        </CardContent>
      </Card>

      <CategoryFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        category={editingCategory}
      />
    </div>
  );
};