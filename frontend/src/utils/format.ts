import { format } from 'date-fns';
import { utcToZonedTime } from 'date-fns-tz';

const TIMEZONE = 'Asia/Ho_Chi_Minh';

export const formatCurrency = (amount: number): string => {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
};

export const formatDateTime = (iso: string): string => {
  try {
    const date = utcToZonedTime(new Date(iso), TIMEZONE);
    return format(date, 'dd/MM/yyyy HH:mm');
  } catch {
    return iso;
  }
};

export const formatDate = (iso: string): string => {
  try {
    const date = utcToZonedTime(new Date(iso), TIMEZONE);
    return format(date, 'dd/MM/yyyy');
  } catch {
    return iso;
  }
};