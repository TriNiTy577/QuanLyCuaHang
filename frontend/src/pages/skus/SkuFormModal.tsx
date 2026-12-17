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

/**
 * Extract detailed error message from backend response
 * Backend returns: { code, message, details?: { field, message }[] | Record<string, string> }
 */
function extractSkuErrorMessage(error: unknown): string {
  const err = error as {
    response?: {
      data?: {
        message?: string | string[];
        error?: string;
        code?: string;
        details?: Array<{ field?: string; message?: string }> | Record<string, string>;
      };
    };
    data?: {
      message?: string | string[];
      error?: string;
      code?: string;
      details?: Array<{ field?: string; message?: string }> | Record<string, string>;
    };
    code?: string;
    message?: string;
  };

  const data = err?.response?.data ?? err?.data;

  if (data) {
    // 1. Validation details array: [{ field, message }]
    if (Array.isArray(data.details) && data.details.length > 0) {
      return data.details
        .map((d) => {
          const field = d.field ? `${d.field}: ` : '';
          return `${field}${d.message || ''}`.trim();
        })
        .filter(Boolean)
        .join('; ');
    }

    // 2. Validation details object: { field: message }
    if (data.details && typeof data.details === 'object' && !Array.isArray(data.details)) {
      const msgs = Object.entries(data.details)
        .map(([field, msg]) => `${field}: ${msg}`)
        .filter(Boolean);
      if (msgs.length > 0) return msgs.join('; ');
    }

    // 3. Direct message array
    if (Array.isArray(data.message) && data.message.length > 0) {
      return data.message.join('; ');
    }

    // 4. Direct message string (if not generic)
    if (typeof data.message === 'string' && data.message && data.message !== 'Dữ liệu không hợp lệ') {
      return data.message;
    }

    // 5. Error field
    if (typeof data.error === 'string' && data.error) {
      return data.error;
    }

    // 6. Error code mapping
    const code = data.code ?? err?.code;
    if (code) {
      const errorMessages: Record<string, string> = {
        DUPLICATE_BARCODE: 'Mã vạch đã tồn tại',
        VALIDATION_ERROR: 'Dữ liệu không hợp lệ',
        BARCODE_NOT_FOUND: 'Không tìm thấy mã vạch',
      };
      if (errorMessages[code]) return errorMessages[code];
    }
  }

  // Fallback to original error message
  return err?.message ?? 'Đã có lỗi xảy ra';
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
  const hasExpiry = watch('has_expiry');
  const statusValue = watch('status');

  const selectedCategory = categories?.find((c) => c.id === categoryId);
  const internalCodePreview = isEdit && sku?.internalCode
    ? sku.internalCode
    : selectedCategory
      ? `NB${String(selectedCategory.id).padStart(2, '0')}xxxxxx`
      : 'NBxxxxxxxx';

  // Auto-fill min_stock from selected category when creating new SKU
  useEffect(() => {
    if (!isOpen) return;
    if (sku) {
      reset({
        category_id: sku.categoryId,
        name: sku.name,
        barcode: sku.barcode || '',
        unit: sku.unit,
        price: sku.price,
        min_stock: sku.minStock ?? 0,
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

  // Auto-fill min_stock when category changes (create mode)
  useEffect(() => {
    if (!isEdit && categoryId > 0) {
      const cat = categories?.find((c) => c.id === categoryId);
      if (cat && typeof cat.minStockDefault === 'number') {
        setValue('min_stock', cat.minStockDefault);
      }
    }
  }, [categoryId, isEdit, categories, setValue]);

  const handleCategoryChange = (value: string) => {
    const nextId = value ? Number(value) : 0;
    setValue('category_id', nextId, { shouldValidate: true });
  };

  const onSubmit = async (values: SkuFormValues) => {
    try {
      const barcodeTrimmed = values.barcode?.trim();

      if (isEdit && sku) {
        // For update: send empty string "" to clear barcode, undefined to keep unchanged
        const barcodePayload = barcodeTrimmed === '' ? '' : (barcodeTrimmed || undefined);

        const updatePayload: UpdateSkuRequest = {
          category_id: values.category_id,
          name: values.name.trim(),
          barcode: barcodePayload,
          unit: values.unit.trim(),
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
          barcode: barcodeTrimmed || undefined, // omit if empty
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
      // Don't show toast if mutation hook already handled it (onError callback)
      // Only show toast if we're catching it here without onError in mutation
      const message = extractSkuErrorMessage(error);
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
                disabled={isEdit}
                {...register('price')}
                error={errors.price?.message}
                onFocus={(e) => e.currentTarget.select()}
              />
              {isEdit && (
                <p className="text-xs text-surface-500">
                  Dùng nút &quot;Đổi giá&quot; ở bảng SKU để cập nhật giá và lập danh sách tem in lại.
                </p>
              )}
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
                onFocus={(e) => e.currentTarget.select()}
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

          {/* Internal code preview - ALWAYS show (no conditional height jumping) */}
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