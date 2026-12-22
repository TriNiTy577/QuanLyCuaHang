import { useState, useEffect, useCallback } from 'react';
import { useForm, useFieldArray, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useParams, useNavigate } from 'react-router';
import { ArrowLeftIcon, PlusIcon, Trash2Icon, SearchIcon } from 'lucide-react';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { Badge } from '@/components/ui/Badge';
import { useToast } from '@/components/ui/Toast';
import { useCreateGoodsReceipt, useUpdateGoodsReceipt, useGoodsReceipt } from '@/api/goodsReceipts';
import { useSkus } from '@/api/skus';
import { skusApi } from '@/api/skus';
import { formatCurrency } from '@/utils/format';
import type { Sku, CreateGoodsReceiptRequest, UpdateGoodsReceiptRequest } from '@/types/api';
import { Link } from 'react-router';

const lineSchema = z.object({
  sku_id: z.number().min(1, 'Vui lòng chọn sản phẩm'),
  quantity: z.coerce.number().min(1, 'Số lượng phải >= 1'),
  unit_price: z.coerce.number().min(0, 'Đơn giá phải >= 0'),
  expiry_date: z.string().optional(),
});

const formSchema = z.object({
  delivery_note_no: z.string().min(1, 'Số chứng từ không được để trống'),
  received_at: z.string().min(1, 'Ngày nhập không được để trống'),
  lines: z.array(lineSchema).min(1, 'Phải có ít nhất 1 dòng hàng'),
}).superRefine((data, ctx) => {
  // Check for duplicate SKUs in lines - allow same sku_id with different expiry_date
  const seen = new Set<string>();
  data.lines.forEach((line, index) => {
    const key = `${line.sku_id}|${line.expiry_date ?? 'no-expiry'}`;
    if (seen.has(key)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Không được trùng sản phẩm với cùng hạn sử dụng trong phiếu nhập',
        path: ['lines', index, 'sku_id'],
      });
    }
    seen.add(key);
  });

  // Validate expiry_date for SKUs that require it
  // Note: We don't have access to SKU info here, validation will be done in component
});

type FormValues = z.infer<typeof formSchema>;
type LineFormValues = z.infer<typeof lineSchema>;

function extractErrorMessage(error: unknown): string {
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
    if (Array.isArray(data.details) && data.details.length > 0) {
      return data.details
        .map((d) => {
          const field = d.field ? `${d.field}: ` : '';
          return `${field}${d.message || ''}`.trim();
        })
        .filter(Boolean)
        .join('; ');
    }

    if (data.details && typeof data.details === 'object' && !Array.isArray(data.details)) {
      const msgs = Object.entries(data.details)
        .map(([field, msg]) => `${field}: ${msg}`)
        .filter(Boolean);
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

    const code = data.code ?? err?.code;
    if (code) {
      const errorMessages: Record<string, string> = {
        DUPLICATE_DELIVERY_NOTE: 'Số chứng từ nhập kho đã tồn tại',
        MISSING_EXPIRY: 'Sản phẩm có hạn sử dụng phải nhập ngày hết hạn',
        EXPIRED_STOCK: 'Sản phẩm đã hết hạn',
        VALIDATION_ERROR: 'Dữ liệu không hợp lệ',
        OUT_OF_STOCK: 'Không đủ hàng trong kho',
      };
      if (errorMessages[code]) return errorMessages[code];
    }
  }

  return err?.message ?? 'Đã có lỗi xảy ra';
}

interface SkuSuggestion {
  sku: Sku;
  matchType: 'barcode' | 'internalCode' | 'name';
}

export const GoodsReceiptFormPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = !!id;
  const receiptId = id ? Number(id) : null;
  const { toast } = useToast();

  const [searchTerm, setSearchTerm] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedSuggestionIndex, setSelectedSuggestionIndex] = useState(-1);

  const createMutation = useCreateGoodsReceipt();
  const updateMutation = useUpdateGoodsReceipt();
  const { data: receipt } = useGoodsReceipt(receiptId ?? 0, { enabled: isEdit });
  const { data: skusData } = useSkus({ status: 'ACTIVE', q: searchTerm.trim() || undefined, size: 50 });

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      delivery_note_no: '',
      received_at: new Date().toISOString().slice(0, 16),
      lines: [],
    },
  });

  const { fields, append, remove } = useFieldArray({ control, name: 'lines' });
  const watchedLines = useWatch({ control, name: 'lines' });

  // Load data when editing
  useEffect(() => {
    if (isEdit && receipt) {
      reset({
        delivery_note_no: receipt.deliveryNoteNo,
        received_at: receipt.receivedAt.slice(0, 16),
        lines: receipt.lines.map((line) => ({
          sku_id: line.skuId,
          quantity: line.quantity,
          unit_price: line.unitPrice,
          expiry_date: line.expiryDate ?? '',
        })),
      });
    }
  }, [receipt, isEdit, reset]);

  // Get SKU by ID from cached data
  const getSkuById = useCallback((skuId: number): Sku | undefined => {
    return skusData?.data.find((s: Sku) => s.id === skuId);
  }, [skusData]);

  // Build filtered suggestions for autocomplete
  const suggestions: SkuSuggestion[] = skusData?.data
    .filter((sku: Sku) => {
      const term = searchTerm.toLowerCase().trim();
      if (!term) return false;
      return (
        sku.name.toLowerCase().includes(term) ||
        sku.barcode?.toLowerCase().includes(term) ||
        sku.internalCode.toLowerCase().includes(term)
      );
    })
    .slice(0, 10)
    .map((sku: Sku) => ({
      sku,
      matchType: searchTerm.toLowerCase() === sku.barcode?.toLowerCase() ? 'barcode' :
                 searchTerm.toLowerCase() === sku.internalCode.toLowerCase() ? 'internalCode' : 'name',
    })) ?? [];

  const handleAddLine = () => {
    if (!searchTerm.trim() || suggestions.length === 0) return;

    const sku = suggestions[0].sku;
    const alreadyExists = watchedLines.some(
      (l) => l.sku_id === sku.id && l.expiry_date === (sku.hasExpiry ? '' : 'no-expiry')
    );

    if (alreadyExists) {
      toast({ title: 'Lỗi', description: 'Sản phẩm với cùng hạn sử dụng đã có trong phiếu nhập', variant: 'error' });
      return;
    }

    append({
      sku_id: sku.id,
      quantity: 1,
      unit_price: sku.price ?? 0,
      expiry_date: '',
    });

    setSearchTerm('');
    setShowSuggestions(false);
    setSelectedSuggestionIndex(-1);
  };

  // Barcode scan via API
  const handleBarcodeScan = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    const input = searchTerm.trim();
    if (!input) return;

    // Use local search as primary, API as fallback for exact match
    const foundSku = skusData?.data.find((s: Sku) =>
      s.barcode === input || s.internalCode === input
    );

    if (foundSku) {
      const alreadyExists = watchedLines.some(
        (l) => l.sku_id === foundSku.id && l.expiry_date === (foundSku.hasExpiry ? '' : 'no-expiry')
      );
      if (alreadyExists) {
        toast({ title: 'Lỗi', description: 'Sản phẩm với cùng hạn sử dụng đã có trong phiếu nhập', variant: 'error' });
        return;
      }

      append({
        sku_id: foundSku.id,
        quantity: 1,
        unit_price: foundSku.price,
        expiry_date: '',
      });
      setSearchTerm('');
      setShowSuggestions(false);
      setSelectedSuggestionIndex(-1);
    } else {
      // Try API call for barcode that might not be in cached list
      try {
        const sku = await skusApi.findByCode(input);
        const alreadyExists = watchedLines.some(
          (l) => l.sku_id === sku.id && l.expiry_date === (sku.hasExpiry ? '' : 'no-expiry')
        );
        if (alreadyExists) {
          toast({ title: 'Lỗi', description: 'Sản phẩm với cùng hạn sử dụng đã có trong phiếu nhập', variant: 'error' });
          return;
        }

        append({
          sku_id: sku.id,
          quantity: 1,
          unit_price: sku.price,
          expiry_date: '',
        });
        setSearchTerm('');
        setShowSuggestions(false);
        setSelectedSuggestionIndex(-1);
      } catch {
        toast({ title: 'Lỗi', description: 'Không tìm thấy mã vạch', variant: 'error' });
      }
    }
  }, [searchTerm, skusData, watchedLines, append, toast]);

  // Handle keyboard navigation for suggestions
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!showSuggestions || suggestions.length === 0) {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleBarcodeScan(e as unknown as React.FormEvent);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedSuggestionIndex((prev) => Math.min(prev + 1, suggestions.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedSuggestionIndex((prev) => Math.max(prev - 1, -1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (selectedSuggestionIndex >= 0) {
        const sku = suggestions[selectedSuggestionIndex].sku;
        const alreadyExists = watchedLines.some(
          (l) => l.sku_id === sku.id && l.expiry_date === (sku.hasExpiry ? '' : 'no-expiry')
        );
        if (!alreadyExists) {
          append({
            sku_id: sku.id,
            quantity: 1,
            unit_price: sku.price ?? 0,
            expiry_date: '',
          });
        }
        setSearchTerm('');
        setShowSuggestions(false);
        setSelectedSuggestionIndex(-1);
      } else {
        handleBarcodeScan(e as unknown as React.FormEvent);
      }
    } else if (e.key === 'Escape') {
      setShowSuggestions(false);
      setSelectedSuggestionIndex(-1);
    }
  };

  const handleSearchChange = (value: string) => {
    setSearchTerm(value);
    setShowSuggestions(value.trim().length > 0);
    setSelectedSuggestionIndex(-1);
  };

  const handleSubmitForm = async (values: FormValues) => {
    // Final validation: check expiry_date for SKUs with hasExpiry
    for (let i = 0; i < values.lines.length; i++) {
      const line = values.lines[i];
      const sku = getSkuById(line.sku_id);
      if (sku?.hasExpiry && !line.expiry_date) {
        toast({ title: 'Lỗi', description: `Dòng ${i + 1}: Sản phẩm "${sku.name}" có hạn sử dụng, bắt buộc nhập HSD`, variant: 'error' });
        return;
      }
      if (sku?.hasExpiry && line.expiry_date) {
        const expiryDate = new Date(line.expiry_date);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        if (expiryDate < today) {
          toast({ title: 'Lỗi', description: `Dòng ${i + 1}: HSD không được là ngày trong quá khứ`, variant: 'error' });
          return;
        }
      }
    }

    const payload: CreateGoodsReceiptRequest = {
      delivery_note_no: values.delivery_note_no.trim(),
      received_at: values.received_at,
      lines: values.lines.map((line) => ({
        sku_id: line.sku_id,
        quantity: line.quantity,
        unit_price: line.unit_price,
        expiry_date: line.expiry_date || undefined,
      })),
    };

    try {
      if (isEdit && receiptId) {
        const updatePayload: UpdateGoodsReceiptRequest = {
          delivery_note_no: payload.delivery_note_no,
          received_at: payload.received_at,
          lines: payload.lines,
        };
        await updateMutation.mutateAsync({ id: receiptId, payload: updatePayload });
        toast({ title: 'Thành công', description: 'Đã cập nhật phiếu nhập', variant: 'success' });
      } else {
        await createMutation.mutateAsync(payload);
        toast({ title: 'Thành công', description: 'Đã tạo phiếu nhập mới', variant: 'success' });
      }
      navigate('/goods-receipts');
    } catch (error) {
      const message = extractErrorMessage(error);
      toast({ title: 'Lỗi', description: message, variant: 'error' });
    }
  };

  const lineTotal = (line: LineFormValues) => {
    return (line.quantity ?? 0) * (line.unit_price ?? 0);
  };

  const subtotal = watchedLines.reduce((sum, line) => sum + lineTotal(line), 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link to="/goods-receipts">
          <Button variant="ghost" size="icon">
            <ArrowLeftIcon className="h-4 w-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-surface-900">
            {isEdit ? 'Chỉnh sửa phiếu nhập' : 'Tạo phiếu nhập mới'}
          </h1>
          <p className="text-surface-500">
            {isEdit ? 'Cập nhật thông tin phiếu nhập kho' : 'Tạo phiếu nhập hàng mới'}
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Thông tin phiếu nhập</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form id="goods-receipt-form" onSubmit={handleSubmit(handleSubmitForm)} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="delivery_note_no">Số chứng từ <span className="text-danger-600">*</span></Label>
                <Input
                  id="delivery_note_no"
                  placeholder="VD: PN-20240115-001"
                  {...register('delivery_note_no')}
                  error={errors.delivery_note_no?.message}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="received_at">Ngày nhập <span className="text-danger-600">*</span></Label>
                <Input
                  id="received_at"
                  type="datetime-local"
                  {...register('received_at')}
                  error={errors.received_at?.message}
                />
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Chi tiết phiếu nhập</CardTitle>
          <div className="flex items-center gap-2">
            <div className="relative w-80">
              <SearchIcon className="absolute left-2.5 top-2.5 h-4 w-4 text-surface-400" />
              <Input
                placeholder="Tìm sản phẩm / Quét mã vạch (Enter để thêm)..."
                className="pl-9"
                value={searchTerm}
                onChange={(e) => handleSearchChange(e.target.value)}
                onKeyDown={handleKeyDown}
                onFocus={() => setShowSuggestions(searchTerm.trim().length > 0 && suggestions.length > 0)}
                onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
              />
              {/* Autocomplete Dropdown */}
              {showSuggestions && suggestions.length > 0 && (
                <div className="absolute z-50 w-full mt-1 rounded-md border bg-white shadow-lg max-h-60 overflow-auto">
                  {suggestions.map((suggestion, index) => (
                    <button
                      key={`${suggestion.sku.id}-${index}`}
                      type="button"
                      className={`w-full px-3 py-2 text-left text-sm flex items-center gap-2 ${
                        index === selectedSuggestionIndex ? 'bg-primary-50' : 'hover:bg-surface-50'
                      }`}
                      onClick={() => {
                        const alreadyExists = watchedLines.some(
                          (l) => l.sku_id === suggestion.sku.id && l.expiry_date === (suggestion.sku.hasExpiry ? '' : 'no-expiry')
                        );
                        if (!alreadyExists) {
                          append({
                            sku_id: suggestion.sku.id,
                            quantity: 1,
                            unit_price: suggestion.sku.price ?? 0,
                            expiry_date: '',
                          });
                        }
                        setSearchTerm('');
                        setShowSuggestions(false);
                        setSelectedSuggestionIndex(-1);
                      }}
                    >
                      <span className="flex-1 min-w-0 font-medium text-surface-900 truncate">{suggestion.sku.name}</span>
                      <span className="text-xs font-mono text-surface-500 whitespace-nowrap">
                        {suggestion.matchType === 'barcode' && 'Mã vạch: '}{suggestion.sku.barcode}
                        {suggestion.matchType === 'internalCode' && 'Mã NB: '}{suggestion.sku.internalCode}
                      </span>
                      <span className="text-xs text-surface-500 whitespace-nowrap">{suggestion.sku.unit}</span>
                      {suggestion.sku.hasExpiry && (
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-amber-300 bg-amber-50 text-amber-700">
                          HSD
                        </Badge>
                      )}
                    </button>
                  ))}
                </div>
              )}
              {showSuggestions && suggestions.length === 0 && searchTerm.trim() && (
                <div className="absolute z-50 w-full mt-1 rounded-md border bg-white shadow-lg p-3 text-sm text-surface-500">
                  Không tìm thấy sản phẩm. Nhấn Enter để tìm theo mã vạch qua API.
                </div>
              )}
            </div>
            <Button variant="outline" size="sm" onClick={handleAddLine} disabled={!searchTerm.trim() || suggestions.length === 0}>
              <PlusIcon className="h-4 w-4 mr-1" />
              Thêm
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-[200px]">Sản phẩm</TableHead>
                <TableHead className="min-w-[120px]">Mã vạch / Mã nội bộ</TableHead>
                <TableHead className="w-[100px] text-right">Số lượng</TableHead>
                <TableHead className="w-[130px] text-right">Đơn giá</TableHead>
                <TableHead className="w-[130px]">Hết hạn (FEFO)</TableHead>
                <TableHead className="w-[130px] text-right">Thành tiền</TableHead>
                <TableHead className="w-[50px] text-right"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {fields.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-surface-500 py-8">
                    Chưa có dòng hàng. Tìm kiếm sản phẩm hoặc quét mã vạch để thêm.
                  </TableCell>
                </TableRow>
              ) : (
                fields.map((field, index) => {
                  const line = watchedLines[index];
                  const sku = line ? getSkuById(line.sku_id) : undefined;
                  const lineErr = errors.lines?.[index];
                  const requiresExpiry = sku?.hasExpiry;
                  const expiryError = requiresExpiry && line && !line.expiry_date ? 'Bắt buộc nhập HSD' : undefined;

                  return (
                    <TableRow key={field.id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-surface-900">{sku?.name ?? 'Đang tải...'}</span>
                          {sku?.hasExpiry && (
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-amber-300 bg-amber-50 text-amber-700">
                              HSD
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm font-mono text-surface-600">
                        <div>{sku?.barcode ?? '-'}</div>
                        <div className="text-xs text-surface-400">{sku?.internalCode}</div>
                      </TableCell>
                      <TableCell className="text-right">
                        <Input
                          type="number"
                          min="1"
                          className="w-24 text-right"
                          onFocus={(e) => e.target.select()}
                          {...register(`lines.${index}.quantity`, { valueAsNumber: true })}
                        />
                        {lineErr?.quantity && <p className="text-xs text-danger-600 mt-1">{lineErr.quantity.message}</p>}
                      </TableCell>
                      <TableCell className="text-right">
                        <Input
                          type="number"
                          min="0"
                          step="100"
                          className="w-32 text-right"
                          onFocus={(e) => e.target.select()}
                          {...register(`lines.${index}.unit_price`, { valueAsNumber: true })}
                        />
                        {lineErr?.unit_price && <p className="text-xs text-danger-600 mt-1">{lineErr.unit_price.message}</p>}
                      </TableCell>
                      <TableCell>
                        <Input
                          type="date"
                          className="w-full"
                          disabled={!requiresExpiry}
                          min={new Date().toISOString().split('T')[0]}
                          {...register(`lines.${index}.expiry_date`)}
                        />
                        {expiryError && <p className="text-xs text-danger-600 mt-1">{expiryError}</p>}
                        {requiresExpiry && (
                          <p className="text-xs text-surface-500 mt-1">Bắt buộc</p>
                        )}
                        {!requiresExpiry && (
                          <p className="text-xs text-surface-400 mt-1">Không áp dụng</p>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-medium text-surface-700">
                        {line ? formatCurrency(lineTotal(line)) : '0₫'}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-destructive"
                          onClick={() => remove(index)}
                          disabled={isSubmitting}
                        >
                          <Trash2Icon className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
              {fields.length > 0 && (
                <TableRow className="bg-surface-50 font-semibold">
                  <TableCell colSpan={5} className="text-right">Tổng cộng:</TableCell>
                  <TableCell className="text-right">{formatCurrency(subtotal)}</TableCell>
                  <TableCell></TableCell>
                </TableRow>
              )}
            </TableBody>
              </Table>

          {errors.lines && (
            <p className="text-sm text-danger-600 mt-2">{errors.lines.message}</p>
          )}
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Link to="/goods-receipts">
          <Button variant="outline" disabled={isSubmitting}>Hủy</Button>
        </Link>
        <Button
          type="submit"
          form="goods-receipt-form"
          loading={isSubmitting}
          disabled={isSubmitting}
        >
          {isEdit ? 'Cập nhật' : 'Tạo mới'}
        </Button>
      </div>
    </div>
  );
};