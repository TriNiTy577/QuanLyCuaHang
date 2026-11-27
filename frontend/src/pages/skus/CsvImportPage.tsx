import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ArrowLeftIcon, UploadIcon } from 'lucide-react';
import { Link } from 'react-router';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';

export const CsvImportPage = () => {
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
          <p className="text-surface-500">Tải lên file CSV để nhập hàng loạt sản phẩm</p>
        </div>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Tải lên file CSV</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6 max-w-2xl">
          <div className="space-y-2">
            <Label htmlFor="csvFile">Chọn file CSV</Label>
            <Input
              id="csvFile"
              type="file"
              accept=".csv"
              className="border-dashed border-2 border-border-color hover:border-primary-300"
            />
            <p className="text-sm text-surface-500">
              File CSV phải có các cột: category_name, name, barcode, unit, price, min_stock, has_expiry
            </p>
          </div>
          <div className="p-4 border border-border-color rounded-lg bg-surface-50">
            <h3 className="font-medium mb-2">Cấu trúc file CSV mẫu:</h3>
            <pre className="text-sm text-surface-600 bg-white p-3 rounded border overflow-x-auto">
{`category_name,name,barcode,unit,price,min_stock,has_expiry
"Đồ ăn","Bánh mì","8934567890123","cái",15000,10,true
"Đồ uống","Nước suối","8934567890124","chai",5000,20,false`}
            </pre>
          </div>
          <div className="flex justify-end gap-2">
            <Link to="/skus">
              <Button variant="outline">Quay lại</Button>
            </Link>
            <Button>
              <UploadIcon className="h-4 w-4 mr-2" />
              Xem trước & Nhập
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};