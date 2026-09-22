import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '../api/errors';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      /**
       * TanStack Query retries every failure three times by default. For a 4xx
       * that is pointless — a 404 or 403 will not change on retry — and it
       * delays the error the user should see by several seconds. Only network
       * failures and 5xx get a second chance.
       */
      retry: (failureCount, error) => {
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
        return failureCount < 2;
      },
    },
  },
});
