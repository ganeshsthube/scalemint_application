import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './context/AuthContext';
import { ToastViewport } from './components/ToastViewport';
import { mutationErrorMessage, showToast, type MutationFeedbackMeta } from './lib/mutationFeedback';
import './index.css';
import App from './App.tsx';

const queryClient = new QueryClient({
  mutationCache: new MutationCache({
    onSuccess: (data, _variables, _context, mutation) => {
      const feedback = mutation.options.meta as MutationFeedbackMeta | undefined;
      if (feedback?.silent) return;
      const message = typeof feedback?.successMessage === 'function'
        ? feedback.successMessage(data)
        : feedback?.successMessage ?? 'Changes saved successfully.';
      showToast('success', message);
    },
    onError: (error, _variables, _context, mutation) => {
      const feedback = mutation.options.meta as MutationFeedbackMeta | undefined;
      if (feedback?.silent) return;
      showToast('error', feedback?.errorMessage ?? mutationErrorMessage(error));
    },
  }),
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <App />
          <ToastViewport />
        </AuthProvider>
      </QueryClientProvider>
    </BrowserRouter>
  </StrictMode>,
);
