import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { AuthProvider } from './auth/AuthProvider';
import { configError } from './config';
import { queryClient } from './lib/query-client';
import { router } from './router';
import './index.css';

const container = document.getElementById('root');
if (!container) throw new Error('#root element missing from index.html');

const root = createRoot(container);

if (configError) {
  // A misconfigured build must say so on screen. Without this the app would
  // render nothing at all and the reason would only be in the console.
  root.render(
    <main style={{ maxWidth: '32rem', margin: '4rem auto', padding: '0 1.5rem' }}>
      <h1 style={{ fontSize: '1.25rem' }}>DevBoard cannot start</h1>
      <p>{configError}</p>
    </main>,
  );
} else {
  // Order matters: AuthProvider needs the query client (to clear it on logout),
  // and the routes need AuthProvider (the guards read the auth state).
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
