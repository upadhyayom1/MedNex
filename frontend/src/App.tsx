import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { AuthProvider } from '@/context/AuthContext';
import { AppDataProvider } from '@/context/AppDataContext';
import { AppRouter } from '@/routes/AppRouter';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <AppDataProvider>
          <AppRouter />
          <Toaster
            theme="light"
            position="top-right"
            toastOptions={{
              style: {
                background: '#FFFFFF',
                border: '1px solid #E5E0D5',
                color: '#16302B',
                boxShadow: '0 8px 24px rgba(22, 48, 43, 0.08)',
              },
            }}
          />
        </AppDataProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
