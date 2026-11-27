import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { ArrowLeftIcon } from 'lucide-react';
import { Link } from 'react-router';
import { useParams } from 'react-router';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/Select';

export const SkuFormPage = () => {
  const { id } = useParams();
  const isEdit = !!id;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link to="/skus">
          <Button variant="ghost" size="icon">
            <ArrowLeftIcon className="h-4 w-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-surface-900">
            {isEdit ? 'Chỉnh sửa sản phẩm' : 'Thêm sản phẩm mới'}
          </h1>
          <p className="text-surface-500">
            {isEdit ? 'Cập nhật thông tin sản phẩm' : 'Tạo sản phẩm mới'}
          </p>
        </div>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Thông tin sản phẩm</CardTitle>
        </CardHeader>
        <CardContent>
          <form className="space-y-4 max-w-2xl">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="categoryId">Danh mục *</Label>
                <Select>
                  <SelectTrigger>
                    <SelectValue placeholder="Chọn danh mục" />
                    <SelectContent>
                      <SelectItem value="">Chưa có danh mục - Phase 0</SelectItem>
                    </SelectContent>
                  </SelectTrigger>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="name">Tên sản phẩm *</Label>
                <Input id="name" placeholder="Nhập tên sản phẩm" />
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="barcode">Mã vạch</Label>
                <Input id="barcode" placeholder="Quét hoặc nhập mã vạch" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="unit">Đơn vị tính *</Label>
                <Input id="unit" placeholder="Ví dụ: cái, hộp, kg" />
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="price">Giá bán (VNĐ) *</Label>
                <Input id="price" type="number" placeholder="0" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="minStock">Tồn kho tối thiểu</Label>
                <Input id="minStock" type="number" placeholder="0" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="status">Trạng thái</Label>
                <Select>
                  <SelectTrigger>
                    <SelectValue placeholder="ACTIVE" />
                    <SelectContent>
                      <SelectItem value="ACTIVE">Đang bán</SelectItem>
                      <SelectItem value="DISCONTINUED">Ngừng bán</SelectItem>
                    </SelectContent>
                  </SelectTrigger>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Có hạn sử dụng</Label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" className="rounded border-border-color text-primary-600 focus:ring-primary-500" />
                <span className="text-sm">Sản phẩm có ngày hết hạn (FEFO)</span>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <Link to="/skus">
                <Button variant="outline">Hủy</Button>
              </Link>
              <Button type="submit">{isEdit ? 'Cập nhật' : 'Tạo mới'}</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};