import { useState, useCallback, Fragment } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import {
  ArrowLeftIcon,
  UploadIcon,
  DownloadIcon,
  CheckCircleIcon,
  AlertCircleIcon,
  XCircleIcon,
  ChevronRightIcon,
  RotateCcwIcon,
  FileTextIcon,
} from 'lucide-react';
import { Link } from 'react-router';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { Badge } from '@/components/ui/Badge';
import { Separator } from '@/components/ui/Separator';
import { usePreviewSkuImport, useConfirmSkuImport } from '@/api/skus';
import { useToast } from '@/components/ui/Toast';
import type { CsvPreviewRow, CsvPreviewResponse, CsvConfirmResponse } from '@/types/api';
import { formatCurrency } from '@/utils/format';
import { cn } from '@/utils/cn';

type Step = 1 | 2 | 3;

interface StepState {
  step: Step;
  file?: File;
  previewData?: CsvPreviewResponse;
  confirmData?: CsvConfirmResponse;
}

const SAMPLE_CSV_CONTENT = `category_name,sku_name,barcode,unit,price,min_stock,has_expiry
"Đồ gia dụng nhỏ","Khăn lau bếp đa năng","8934567890123","cái",15000,10,false
"Gia vị & Dầu ăn","Tương ớt Chin-su 250g","8934567890124","chai",14000,20,true
"Mì & Thực phẩm khô","Mì Hảo Hảo tôm chua cay","","gói",4500,50,true`;

const STEP_LABELS: Record<Step, { label: string; description: string }> = {
  1: { label: 'Bước 1: Tải lên file', description: 'Kéo thả hoặc chọn file CSV để xem trước' },
  2: { label: 'Bước 2: Xem trước & Xác nhận', description: 'Kiểm tra dữ liệu, lỗi sẽ hiển thị lên đầu' },
  3: { label: 'Bước 3: Kết quả', description: 'Xem kết quả nhập và tải file lỗi nếu có' },
};

const REQUIRED_COLUMNS = ['category_name', 'sku_name', 'barcode', 'unit', 'price', 'min_stock', 'has_expiry'];

const isCsvFile = (file?: File | null): file is File => {
  if (!file) return false;
  return file.name.toLowerCase().endsWith('.csv') || file.type === 'text/csv';
};

export const CsvImportPage = () => {
  const { toast } = useToast();
  const previewImport = usePreviewSkuImport();
  const confirmImport = useConfirmSkuImport();

  const [state, setState] = useState<StepState>({ step: 1 });
  const [dragActive, setDragActive] = useState(false);

  const downloadSampleCsv = useCallback(() => {
    const blob = new Blob(['\uFEFF' + SAMPLE_CSV_CONTENT], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'mau_nhap_sku.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast({ title: 'Đã tải mẫu', description: 'File CSV mẫu đã được tải về', variant: 'success' });
  }, [toast]);

  const downloadErrorCsv = useCallback((errorRows: CsvPreviewRow[]) => {
    if (!errorRows?.length) return;
    const headers = ['STT', 'Danh mục', 'Tên sản phẩm', 'Mã vạch', 'ĐVT', 'Giá', 'Tồn tối thiểu', 'Có HSD', 'Lý do lỗi'];
    const rows = errorRows.map((row) => [
      String(row.rowNumber ?? ''),
      row.categoryName ?? '',
      row.name ?? '',
      row.barcode ?? '',
      row.unit ?? '',
      String(row.price ?? 0),
      String(row.minStock ?? 0),
      row.hasExpiry ? 'true' : 'false',
      row.errorReason ?? 'Lỗi không xác định',
    ]);
    const csvContent = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `loi_nhap_sku_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, []);

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setDragActive(false);
      const file = e.dataTransfer.files?.[0];
      if (isCsvFile(file)) {
        setState((prev) => ({ ...prev, file }));
      } else {
        toast({ title: 'File không hợp lệ', description: 'Vui lòng chọn file định dạng .csv', variant: 'error' });
      }
    },
    [toast]
  );

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (isCsvFile(file)) {
        setState((prev) => ({ ...prev, file }));
      } else {
        toast({ title: 'File không hợp lệ', description: 'Vui lòng chọn file định dạng .csv', variant: 'error' });
        e.target.value = '';
      }
    },
    [toast]
  );

  const handlePreview = useCallback(async () => {
    if (!state.file) {
      toast({ title: 'Chưa chọn file', description: 'Vui lòng chọn file CSV trước', variant: 'warning' });
      return;
    }
    try {
      const data = await previewImport.mutateAsync(state.file);
      setState((prev) => ({ ...prev, step: 2, previewData: data }));
    } catch (error: unknown) {
      const apiMsg =
        (error as { response?: { data?: { message?: string; error?: string } } })?.response?.data?.message ||
        (error as { response?: { data?: { message?: string; error?: string } } })?.response?.data?.error;
      const message = apiMsg || (error instanceof Error ? error.message : 'Không thể xem trước file CSV');
      toast({ title: 'Lỗi xem trước CSV', description: message, variant: 'error' });
    }
  }, [state.file, previewImport, toast]);

  const handleConfirm = useCallback(async () => {
    if (!state.previewData?.importId) return;
    try {
      const data = await confirmImport.mutateAsync(state.previewData.importId);
      setState((prev) => ({ ...prev, step: 3, confirmData: data }));
      toast({
        title: 'Nhập dữ liệu hoàn tất',
        description: `Đã lưu thành công ${data?.savedCount ?? 0} sản phẩm`,
        variant: 'success',
      });
    } catch (error: unknown) {
      const apiMsg =
        (error as { response?: { data?: { message?: string; error?: string } } })?.response?.data?.message ||
        (error as { response?: { data?: { message?: string; error?: string } } })?.response?.data?.error;
      const message = apiMsg || (error instanceof Error ? error.message : 'Không thể nhập dữ liệu');
      toast({ title: 'Lỗi nhập dữ liệu', description: message, variant: 'error' });
    }
  }, [state.previewData?.importId, confirmImport, toast]);

  const handleRestart = useCallback(() => {
    setState({ step: 1 });
  }, []);

  const handleBackToStep1 = useCallback(() => {
    setState((prev) => ({ ...prev, step: 1, previewData: undefined }));
  }, []);

  const handleContinueImport = useCallback(() => {
    setState({ step: 1 });
  }, []);

  const renderStepIndicator = () => (
    <div className="flex items-center mb-8">
      {[1, 2, 3].map((stepNum, idx) => (
        <Fragment key={stepNum}>
          <div className="flex items-center">
            <div
              className={cn(
                'flex items-center justify-center w-9 h-9 rounded-full text-sm font-semibold transition-all',
                state.step >= stepNum ? 'bg-primary-600 text-white' : 'bg-surface-200 text-surface-500'
              )}
            >
              {state.step > stepNum ? <CheckCircleIcon className="h-5 w-5" /> : stepNum}
            </div>
            {idx < 2 && (
              <div
                className={cn(
                  'w-20 sm:w-28 h-1 mx-2 rounded transition-colors',
                  state.step > stepNum ? 'bg-primary-600' : 'bg-surface-200'
                )}
              />
            )}
          </div>
        </Fragment>
      ))}
    </div>
  );

  const renderStepHeader = (step: Step) => (
    <div className="mb-6">
      <div className="flex items-center gap-3 mb-3">
        <div className="flex items-center justify-center w-8 h-8 rounded-full text-sm font-semibold bg-primary-600 text-white">
          {step}
        </div>
        <div>
          <h2 className="text-lg font-semibold text-surface-900">{STEP_LABELS[step].label}</h2>
          <p className="text-sm text-surface-500">{STEP_LABELS[step].description}</p>
        </div>
      </div>
      <Separator />
    </div>
  );

  const renderStep1 = () => (
    <div className="space-y-6">
      <div
        className={cn(
          'relative border-2 border-dashed rounded-xl p-10 text-center transition-all cursor-pointer',
          dragActive
            ? 'border-primary-500 bg-primary-50'
            : 'border-surface-300 hover:border-primary-400 hover:bg-surface-50/50'
        )}
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
      >
        <input
          type="file"
          id="csvFile"
          accept=".csv,text/csv"
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          onChange={handleFileChange}
        />
        <UploadIcon className="h-10 w-10 mx-auto text-surface-400 mb-3" />
        <p className="text-base font-medium text-surface-900">Kéo thả file CSV vào đây</p>
        <p className="text-sm text-surface-500 mt-1">hoặc nhấn để chọn file từ máy tính</p>
        <p className="text-xs text-surface-400 mt-3">Chỉ chấp nhận file .csv (UTF-8)</p>
      </div>

      {state.file && (
        <div className="p-4 bg-primary-50/50 rounded-lg border border-primary-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <FileTextIcon className="h-6 w-6 text-primary-600 shrink-0" />
            <div>
              <p className="font-medium text-surface-900">{state.file.name}</p>
              <p className="text-xs text-surface-500">{(state.file.size / 1024).toFixed(1)} KB</p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setState({ step: 1 })}
            title="Xóa file đã chọn"
          >
            <XCircleIcon className="h-5 w-5 text-surface-400 hover:text-danger-600" />
          </Button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button type="button" variant="outline" onClick={downloadSampleCsv} className="gap-2">
          <DownloadIcon className="h-4 w-4" />
          Tải file mẫu CSV
        </Button>
        <Button
          type="button"
          onClick={handlePreview}
          disabled={!state.file || previewImport.isPending}
          className="gap-2"
        >
          <UploadIcon className="h-4 w-4" />
          {previewImport.isPending ? 'Đang kiểm tra...' : 'Xem trước dữ liệu'}
        </Button>
      </div>

      <div className="p-4 border border-border-color rounded-lg bg-surface-50/50">
        <h3 className="text-sm font-semibold mb-2.5 text-surface-900">Yêu cầu cột bắt buộc:</h3>
        <div className="flex flex-wrap gap-2">
          {REQUIRED_COLUMNS.map((col) => (
            <Badge key={col} variant="outline" className="text-xs font-mono bg-white">
              {col}
            </Badge>
          ))}
        </div>
        <p className="text-xs text-surface-500 mt-3">
          Cột <code className="font-mono">min_stock</code> và <code className="font-mono">has_expiry</code> có thể để trống (mặc định: 0 và false).
          Cột <code className="font-mono">barcode</code> để trống sẽ tự sinh mã nội bộ.
        </p>
      </div>
    </div>
  );

  const renderStep2 = () => {
    if (!state.previewData) return null;

    const rows = Array.isArray(state.previewData.rows) ? state.previewData.rows : [];
    const errorRows = rows.filter((r) => !r.isValid);
    const validRows = rows.filter((r) => r.isValid);
    const totalRows = state.previewData.totalRows ?? rows.length;
    const validCount = state.previewData.validCount ?? validRows.length;
    const errorCount = state.previewData.errorCount ?? errorRows.length;
    const { importId } = state.previewData;

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card>
            <CardContent className="p-4 flex items-center gap-3">
              <div className="p-2.5 bg-surface-100 rounded-lg">
                <FileTextIcon className="h-5 w-5 text-surface-600" />
              </div>
              <div>
                <p className="text-sm text-surface-500">Tổng dòng</p>
                <p className="text-2xl font-bold text-surface-900">{totalRows}</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex items-center gap-3">
              <div className="p-2.5 bg-success-50 rounded-lg">
                <CheckCircleIcon className="h-5 w-5 text-success-600" />
              </div>
              <div>
                <p className="text-sm text-surface-500">Hợp lệ</p>
                <p className="text-2xl font-bold text-success-600">{validCount}</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 flex items-center gap-3">
              <div className="p-2.5 bg-danger-50 rounded-lg">
                <AlertCircleIcon className="h-5 w-5 text-danger-600" />
              </div>
              <div>
                <p className="text-sm text-surface-500">Lỗi</p>
                <p className="text-2xl font-bold text-danger-600">{errorCount}</p>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
              <span>
                Xem trước dữ liệu{' '}
                {importId && (
                  <code className="font-mono text-xs bg-surface-100 px-2 py-0.5 rounded ml-1">
                    {importId}
                  </code>
                )}
              </span>
              <Badge variant={errorCount > 0 ? 'danger' : 'success'}>
                {errorCount > 0 ? `Có ${errorCount} dòng lỗi` : 'Tất cả hợp lệ'}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-surface-50">
                    <TableHead className="w-[60px] whitespace-nowrap">STT</TableHead>
                    <TableHead className="min-w-[150px] whitespace-nowrap">Danh mục</TableHead>
                    <TableHead className="min-w-[200px] whitespace-nowrap">Tên sản phẩm</TableHead>
                    <TableHead className="w-[130px] whitespace-nowrap">Mã vạch</TableHead>
                    <TableHead className="w-[70px] whitespace-nowrap">ĐVT</TableHead>
                    <TableHead className="w-[110px] text-right whitespace-nowrap">Giá</TableHead>
                    <TableHead className="w-[110px] text-right whitespace-nowrap">Tồn tối thiểu</TableHead>
                    <TableHead className="w-[80px] text-center whitespace-nowrap">HSD</TableHead>
                    <TableHead className="min-w-[200px] whitespace-nowrap">Trạng thái / Lỗi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {errorRows.map((row, idx) => (
                    <TableRow key={`err-${row.rowNumber ?? idx}`} className="bg-danger-50/60">
                      <TableCell className="font-mono text-sm">{row.rowNumber}</TableCell>
                      <TableCell className="text-sm text-surface-600">{row.categoryName}</TableCell>
                      <TableCell className="font-medium text-surface-900">{row.name}</TableCell>
                      <TableCell className="font-mono text-sm">{row.barcode || '<tự sinh>'}</TableCell>
                      <TableCell className="text-sm">{row.unit}</TableCell>
                      <TableCell className="text-right font-medium">{formatCurrency(row.price ?? 0)}</TableCell>
                      <TableCell className="text-right text-sm">{row.minStock ?? 0}</TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant="outline"
                          className={cn(
                            'whitespace-nowrap',
                            row.hasExpiry ? 'text-amber-700 border-amber-300 bg-amber-50' : 'text-surface-500'
                          )}
                        >
                          {row.hasExpiry ? 'Có' : 'Không'}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="danger" className="text-xs">
                          {row.errorReason ?? 'Lỗi dữ liệu'}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                  {validRows.map((row, idx) => (
                    <TableRow key={`ok-${row.rowNumber ?? idx}`}>
                      <TableCell className="font-mono text-sm text-surface-500">{row.rowNumber}</TableCell>
                      <TableCell className="text-sm text-surface-600">{row.categoryName}</TableCell>
                      <TableCell className="font-medium text-surface-900">{row.name}</TableCell>
                      <TableCell className="font-mono text-sm text-primary-600">
                        {row.barcode || '<tự sinh>'}
                      </TableCell>
                      <TableCell className="text-sm">{row.unit}</TableCell>
                      <TableCell className="text-right font-medium">{formatCurrency(row.price ?? 0)}</TableCell>
                      <TableCell className="text-right text-sm">{row.minStock ?? 0}</TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant="outline"
                          className={cn(
                            'whitespace-nowrap',
                            row.hasExpiry ? 'text-amber-700 border-amber-300 bg-amber-50' : 'text-surface-500'
                          )}
                        >
                          {row.hasExpiry ? 'Có' : 'Không'}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="success" className="text-xs whitespace-nowrap">
                          Hợp lệ
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                  {rows.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center text-surface-500 py-8">
                        Không có dữ liệu trong file CSV
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-between">
          <Button type="button" variant="outline" onClick={handleBackToStep1} className="gap-2">
            <ChevronRightIcon className="h-4 w-4 rotate-180" />
            Quay lại
          </Button>
          <Button
            type="button"
            onClick={handleConfirm}
            disabled={validCount === 0 || confirmImport.isPending}
            className="gap-2"
          >
            <CheckCircleIcon className="h-4 w-4" />
            {confirmImport.isPending ? 'Đang nhập...' : `Xác nhận nhập ${validCount} sản phẩm`}
          </Button>
        </div>
      </div>
    );
  };

  const renderStep3 = () => {
    if (!state.confirmData || !state.previewData) return null;

    const savedCount = state.confirmData.savedCount ?? 0;
    const skippedCount = state.confirmData.skippedCount ?? 0;
    const errorRows = Array.isArray(state.confirmData.errorRows) ? state.confirmData.errorRows : [];
    const totalRows = state.previewData.totalRows ?? 0;

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-4 text-center">
              <p className="text-sm text-surface-500 mb-1">Tổng dòng CSV</p>
              <p className="text-3xl font-bold text-surface-900">{totalRows}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 text-center">
              <p className="text-sm text-surface-500 mb-1">Đã lưu</p>
              <p className="text-3xl font-bold text-success-600">{savedCount}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 text-center">
              <p className="text-sm text-surface-500 mb-1">Bỏ qua (trùng)</p>
              <p className="text-3xl font-bold text-amber-600">{skippedCount}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 text-center">
              <p className="text-sm text-surface-500 mb-1">Lỗi</p>
              <p className="text-3xl font-bold text-danger-600">{errorRows.length}</p>
            </CardContent>
          </Card>
        </div>

        {errorRows.length > 0 ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between text-base">
                <span>Chi tiết dòng lỗi ({errorRows.length})</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => downloadErrorCsv(errorRows)}
                  className="gap-2"
                >
                  <DownloadIcon className="h-4 w-4" />
                  Tải file lỗi (.csv)
                </Button>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-surface-50">
                      <TableHead className="w-[60px] whitespace-nowrap">STT</TableHead>
                      <TableHead className="min-w-[150px] whitespace-nowrap">Danh mục</TableHead>
                      <TableHead className="min-w-[200px] whitespace-nowrap">Tên sản phẩm</TableHead>
                      <TableHead className="w-[130px] whitespace-nowrap">Mã vạch</TableHead>
                      <TableHead className="w-[70px] whitespace-nowrap">ĐVT</TableHead>
                      <TableHead className="w-[110px] text-right whitespace-nowrap">Giá</TableHead>
                      <TableHead className="w-[110px] text-right whitespace-nowrap">Tồn tối thiểu</TableHead>
                      <TableHead className="w-[80px] text-center whitespace-nowrap">HSD</TableHead>
                      <TableHead className="min-w-[200px] whitespace-nowrap">Lý do lỗi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {errorRows.map((row, idx) => (
                      <TableRow key={`res-err-${row.rowNumber ?? idx}`} className="bg-danger-50/60">
                        <TableCell className="font-mono text-sm">{row.rowNumber}</TableCell>
                        <TableCell className="text-sm text-surface-600">{row.categoryName}</TableCell>
                        <TableCell className="font-medium text-surface-900">{row.name}</TableCell>
                        <TableCell className="font-mono text-sm">{row.barcode}</TableCell>
                        <TableCell className="text-sm">{row.unit}</TableCell>
                        <TableCell className="text-right font-medium">{formatCurrency(row.price ?? 0)}</TableCell>
                        <TableCell className="text-right text-sm">{row.minStock ?? 0}</TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant="outline"
                            className={cn(
                              'whitespace-nowrap',
                              row.hasExpiry ? 'text-amber-700 border-amber-300 bg-amber-50' : 'text-surface-500'
                            )}
                          >
                            {row.hasExpiry ? 'Có' : 'Không'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant="danger" className="text-xs">
                            {row.errorReason ?? 'Lỗi không xác định'}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className="border-success-200 bg-success-50">
            <CardContent className="p-6 text-center">
              <div className="p-3 bg-success-100 rounded-full w-fit mx-auto mb-3">
                <CheckCircleIcon className="h-8 w-8 text-success-600" />
              </div>
              <h3 className="text-lg font-semibold text-success-700 mb-1">Nhập thành công!</h3>
              <p className="text-success-600">Tất cả {savedCount} sản phẩm hợp lệ đã được lưu vào hệ thống.</p>
            </CardContent>
          </Card>
        )}

        <div className="flex justify-between">
          <Button type="button" variant="outline" onClick={handleRestart} className="gap-2">
            <RotateCcwIcon className="h-4 w-4" />
            Nhập file mới
          </Button>
          <div className="flex gap-2">
            <Link to="/skus">
              <Button type="button" variant="outline" className="gap-2">
                Xem danh sách SKU
                <ChevronRightIcon className="h-4 w-4" />
              </Button>
            </Link>
            <Button type="button" onClick={handleContinueImport} className="gap-2">
              <UploadIcon className="h-4 w-4" />
              Nhập thêm
            </Button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link to="/skus">
          <Button variant="ghost" size="icon">
            <ArrowLeftIcon className="h-4 w-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-surface-900">Nhập sản phẩm từ CSV</h1>
          <p className="text-surface-500">Quy trình 3 bước: Tải lên &rarr; Xem trước &rarr; Xác nhận nhập</p>
        </div>
      </div>

      <Card>
        <CardContent className="pt-6">
          {renderStepIndicator()}
          {state.step === 1 && renderStep1()}
          {state.step === 2 && (
            <>
              {renderStepHeader(2)}
              {renderStep2()}
            </>
          )}
          {state.step === 3 && (
            <>
              {renderStepHeader(3)}
              {renderStep3()}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
};