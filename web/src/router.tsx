import { createBrowserRouter, Navigate } from 'react-router';
import { ProtectedRoute, PublicOnlyRoute } from './auth/route-guards';
import { AppLayout } from './components/AppLayout';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { AnalyticsView } from './pages/board/AnalyticsView';
import { BoardPage } from './pages/board/BoardPage';
import { BoardView } from './pages/board/BoardView';
import { BoardsPage } from './pages/BoardsPage';

// Guards are layout routes, so whether a page is protected is decided by where it sits in the tree.
export const router = createBrowserRouter([
  {
    element: <PublicOnlyRoute />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
    ],
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { path: '/', element: <BoardsPage /> },
          {
            path: '/boards/:boardId',
            element: <BoardPage />,
            children: [
              { index: true, element: <BoardView /> },
              { path: 'analytics', element: <AnalyticsView /> },
            ],
          },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);
