import { QueryProvider } from '@/providers/QueryProvider';
import { AuthProvider } from '@/providers/AuthProvider';
import { RouterProvider } from 'react-router';
import { router } from '@/router/routes';
import { ToastProvider, Toaster } from '@/components/ui/Toast';

function App() {
  return (
    <QueryProvider>
      <AuthProvider>
        <ToastProvider>
          <RouterProvider router={router} />
          <Toaster />
        </ToastProvider>
      </AuthProvider>
    </QueryProvider>
  );
}

export default App;