import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/Select';
import { Checkbox } from '@/components/ui/Checkbox';
import { useCreateSku, useUpdateSku } from '@/api/skus';
import { useCategories } from '@/api/categories';
import { useToast } from '@/components/ui/Toast';
import { getUserErrorMessage } from '@/api/users';
import type { Sku, CreateSkuRequest, UpdateSkuRequest, SkuStatus } from '@/types/api';

const skuSchema = z.object({
  category_id: z.coerce.number().min(1, 'Vui lòng chọn danh mục'),
  name: z.string().min(1, 'Tên sản phẩm không được để trống'),
  barcode: z.string().optional().nullable(),
  unit: z.string().min(1, 'Đơn vị tính không được để trống'),
  price: z.coerce.number().min(0, 'Giá bán phải >= 0'),
  min_stock: z.coerce.number().min(0, 'Tồn tối thiểu phải >= 0').optional().default(0),
  has_expiry: z.boolean().default(false),
  status: z.enum(['ACTIVE', 'DISCONTINUED']).default('ACTIVE'),
});

type SkuFormValues = z.infer<typeof skuSchema>;

interface SkuFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  sku?: Sku | null;
}

export function SkuFormModal({ isOpen, onClose, sku }: SkuFormModalProps) {
  const { toast } = useToast();
  const createSku = useCreateSku();
  const updateSku = useUpdateSku();
  const { data: categories } = useCategories();

  const isEdit = !!sku;

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<SkuFormValues>({
    resolver: zodResolver(skuSchema),
    defaultValues: {
      category_id: 0,
      name: '',
      barcode: '',
      unit: '',
      price: 0,
      min_stock: 0,
      has_expiry: false,
      status: 'ACTIVE',
    },
  });

  const categoryId = watch('category_id');
  const barcodeValue = watch('barcode');
  const hasExpiry = watch('has_expiry');
  const statusValue = watch('status');

  const selectedCategory = categories?.find((c) => c.id === categoryId);
  const internalCodePreview = isEdit && sku?.internalCode
    ? sku.internalCode
    : selectedCategory
      ? `NB${String(selectedCategory.id).padStart(2, '0')}xxxxxx`
      : 'NBxxxxxxxx';

  useEffect(() => {
    if (!isOpen) return;
    if (sku) {
      reset({
        category_id: sku.categoryId,
        name: sku.name,
        barcode: sku.barcode || '',
        unit: sku.unit,
        price: sku.price,
        min_stock: sku.minStock ?? (sku as unknown as { min_stock?: number }).min_stock ?? 0,
        has_expiry: sku.hasExpiry,
        status: sku.status,
      });
    } else {
      reset({
        category_id: 0,
        name: '',
        barcode: '',
        unit: '',
        price: 0,
        min_stock: 0,
        has_expiry: false,
        status: 'ACTIVE',
      });
    }
  }, [sku, reset, isOpen]);

  const handleCategoryChange = (value: string) => {
    const nextId = value ? Number(value) : 0;
    setValue('category_id', nextId, { shouldValidate: true });
    if (!isEdit && nextId > 0) {
      const cat = categories?.find((c) => c.id === nextId);
      if (cat && typeof cat.minStockDefault === 'number') {
        setValue('min_stock', cat.minStockDefault);
      }
    }
  };

  const onSubmit = async (values: SkuFormValues) => {
    try {
      const cleanBarcode = values.barcode?.trim() ? values.barcode.trim() : undefined;

      if (isEdit && sku) {
        const updatePayload: UpdateSkuRequest = {
          category_id: values.category_id,
          name: values.name.trim(),
          barcode: cleanBarcode,
          unit: values.unit.trim(),
          price: values.price,
          min_stock: values.min_stock,
          has_expiry: values.has_expiry,
          status: values.status,
        };
        await updateSku.mutateAsync({ id: sku.id, payload: updatePayload });
        toast({
          title: 'Thành công',
          description: 'Đã cập nhật sản phẩm',
          variant: 'success',
        });
      } else {
        const payload: CreateSkuRequest = {
          category_id: values.category_id,
          name: values.name.trim(),
          barcode: cleanBarcode,
          unit: values.unit.trim(),
          price: values.price,
          min_stock: values.min_stock,
          has_expiry: values.has_expiry,
        };
        await createSku.mutateAsync(payload);
        toast({
          title: 'Thành công',
          description: 'Đã thêm sản phẩm mới',
          variant: 'success',
        });
      }
      onClose();
    } catch (error) {
      const message = await getUserErrorMessage(error);
      toast({
        title: 'Lỗi',
        description: message,
        variant: 'error',
      });
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[520px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Sửa sản phẩm' : 'Thêm sản phẩm mới'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="category_id">
              Danh mục <span className="text-danger-600">*</span>
            </Label>
            <Select
              onValueChange={handleCategoryChange}
              value={categoryId ? String(categoryId) : undefined}
            >
              <SelectTrigger id="category_id">
                <SelectValue placeholder="Chọn danh mục" />
              </SelectTrigger>
              <SelectContent>
                {categories?.map((cat) => (
                  <SelectItem key={cat.id} value={String(cat.id)}>
                    {cat.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.category_id && (
              <p className="text-sm text-danger-600">{errors.category_id.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="name">
              Tên sản phẩm <span className="text-danger-600">*</span>
            </Label>
            <Input
              id="name"
              placeholder="VD: Bánh mì kẹp thịt..."
              {...register('name')}
              error={errors.name?.message}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="barcode">Mã vạch</Label>
            <Input
              id="barcode"
              placeholder="Quét hoặc nhập mã vạch (để trống nếu không có)"
              {...register('barcode')}
              error={errors.barcode?.message}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="unit">
                Đơn vị tính <span className="text-danger-600">*</span>
              </Label>
              <Input
                id="unit"
                placeholder="VD: cái, hộp, kg"
                {...register('unit')}
                error={errors.unit?.message}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="price">
                Giá bán (VNĐ) <span className="text-danger-600">*</span>
              </Label>
              <Input
                id="price"
                type="number"
                min="0"
                step="100"
                {...register('price')}
                error={errors.price?.message}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="min_stock">Tồn kho tối thiểu</Label>
              <Input
                id="min_stock"
                type="number"
                min="0"
                {...register('min_stock')}
                error={errors.min_stock?.message}
              />
            </div>
            {isEdit && (
              <div className="space-y-2">
                <Label htmlFor="status">Trạng thái</Label>
                <Select
                  onValueChange={(v) => setValue('status', v as SkuStatus)}
                  value={statusValue}
                >
                  <SelectTrigger id="status">
                    <SelectValue placeholder="Chọn trạng thái" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ACTIVE">Đang bán</SelectItem>
                    <SelectItem value="DISCONTINUED">Ngừng bán</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          {/* Internal code preview */}
          {(!barcodeValue?.trim() || isEdit) && (
            <div className="space-y-1.5 p-3 bg-surface-50 rounded-lg border border-surface-200">
              <Label className="text-xs font-medium text-surface-500">
                {isEdit ? 'Mã nội bộ' : 'Mã nội bộ (tự động sinh khi để trống mã vạch)'}
              </Label>
              <div className="font-mono text-sm text-primary-600 bg-white px-3 py-2 rounded border">
                {internalCodePreview}
              </div>
              {!isEdit && (
                <p className="text-xs text-surface-500">
                  Format: NB + Category ID (2 số) + 6 số thứ tự
                </p>
              )}
            </div>
          )}

          <div className="space-y-1.5 pt-1">
            <div className="flex items-center gap-2.5">
              <Checkbox
                id="has_expiry"
                checked={hasExpiry ?? false}
                onCheckedChange={(checked) => setValue('has_expiry', Boolean(checked))}
              />
              <Label htmlFor="has_expiry" className="cursor-pointer font-medium">
                Sản phẩm có ngày hết hạn (FEFO)
              </Label>
            </div>
            {hasExpiry && (
              <p className="text-xs text-surface-500 ml-6">
                Khi nhập kho, bắt buộc nhập ngày hết hạn cho lô hàng này
              </p>
            )}
          </div>

          <DialogFooter className="pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Hủy
            </Button>
            <Button type="submit" loading={isSubmitting}>
              {isEdit ? 'Lưu thay đổi' : 'Thêm mới'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}