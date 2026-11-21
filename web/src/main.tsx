import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { AuthProvider } from './auth/AuthProvider';
import { configError } from './config';
import { queryClient } from './lib/query-client';
import { router } from './router';
// Self-hosted, Latin only: no request to a third-party font CDN.
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import './index.css';

const container = document.getElementById('root');
if (!container) throw new Error('#root element missing from index.html');

const root = createRoot(container);

if (configError) {
  // Otherwise a misconfigured build is a blank page with the reason only in the console.
  root.render(
    <main style={{ maxWidth: '32rem', margin: '4rem auto', padding: '0 1.5rem' }}>
      <h1 style={{ fontSize: '1.25rem' }}>DevBoard cannot start</h1>
      <p>{configError}</p>
    </main>,
  );
} else {
  // AuthProvider clears the query cache on logout, and the route guards read auth.
  root.render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </QueryClientProvider>
    </StrictMode>,
  );
}
