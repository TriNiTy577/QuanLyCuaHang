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
import { useCreateCategory, useUpdateCategory } from '@/api/categories';
import { useToast } from '@/components/ui/Toast';
import { getUserErrorMessage } from '@/api/users';
import type { Category } from '@/types/api';

const categorySchema = z.object({
  name: z.string().trim().min(1, 'Tên nhóm hàng không được để trống'),
  min_stock_default: z.coerce.number().min(0, 'Tồn tối thiểu phải >= 0'),
  near_expiry_days: z.coerce.number().min(0, 'Số ngày cảnh báo phải >= 0'),
});

type CategoryFormValues = z.infer<typeof categorySchema>;

interface CategoryFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  category?: Category | null;
}

async function extractCategoryErrorMessage(error: unknown): Promise<string> {
  const err = error as {
    response?: {
      data?: {
        message?: string | string[];
        error?: string;
        details?: Array<{ field?: string; message?: string }> | Record<string, string>;
      };
    };
    data?: {
      message?: string | string[];
      error?: string;
      details?: Array<{ field?: string; message?: string }> | Record<string, string>;
    };
  };

  const data = err?.response?.data ?? err?.data;

  if (data) {
    if (Array.isArray(data.details) && data.details.length > 0) {
      return data.details.map((d) => d.message || d.field).filter(Boolean).join('; ');
    }
    if (data.details && typeof data.details === 'object' && !Array.isArray(data.details)) {
      const msgs = Object.values(data.details).filter(Boolean);
      if (msgs.length > 0) return msgs.join('; ');
    }
    if (Array.isArray(data.message) && data.message.length > 0) {
      return data.message.join('; ');
    }
    if (typeof data.message === 'string' && data.message && data.message !== 'Dữ liệu không hợp lệ') {
      return data.message;
    }
    if (typeof data.error === 'string' && data.error) {
      return data.error;
    }
  }

  return getUserErrorMessage(error);
}

export function CategoryFormModal({ isOpen, onClose, category }: CategoryFormModalProps) {
  const { toast } = useToast();
  const createCategory = useCreateCategory();
  const updateCategory = useUpdateCategory();

  const isEdit = !!category;

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CategoryFormValues>({
    resolver: zodResolver(categorySchema),
    defaultValues: {
      name: '',
      min_stock_default: 10,
      near_expiry_days: 30,
    },
  });

  useEffect(() => {
    if (!isOpen) return;
    if (category) {
      reset({
        name: category.name,
        min_stock_default: category.minStockDefault ?? 0,
        near_expiry_days: category.nearExpiryDays ?? 0,
      });
    } else {
      reset({
        name: '',
        min_stock_default: 10,
        near_expiry_days: 30,
      });
    }
  }, [category, reset, isOpen]);

  const onSubmit = async (values: CategoryFormValues) => {
    try {
      if (isEdit && category) {
        await updateCategory.mutateAsync({
          id: category.id,
          payload: values,
        });
        toast({
          title: 'Thành công',
          description: 'Đã cập nhật nhóm hàng',
          variant: 'success',
        });
      } else {
        await createCategory.mutateAsync(values);
        toast({
          title: 'Thành công',
          description: 'Đã thêm nhóm hàng mới',
          variant: 'success',
        });
      }
      onClose();
    } catch (error) {
      const message = await extractCategoryErrorMessage(error);
      toast({
        title: 'Lỗi',
        description: message,
        variant: 'error',
      });
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Sửa nhóm hàng' : 'Thêm nhóm hàng mới'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="name">
              Tên nhóm hàng <span className="text-danger-600">*</span>
            </Label>
            <Input
              id="name"
              placeholder="VD: Thực phẩm, Đồ uống..."
              {...register('name')}
              error={errors.name?.message}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="min_stock_default">Tồn tối thiểu mặc định</Label>
              <Input
                id="min_stock_default"
                type="number"
                min={0}
                {...register('min_stock_default')}
                error={errors.min_stock_default?.message}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="near_expiry_days">Số ngày báo trước khi hết hạn</Label>
              <Input
                id="near_expiry_days"
                type="number"
                min={0}
                {...register('near_expiry_days')}
                error={errors.near_expiry_days?.message}
              />
            </div>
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