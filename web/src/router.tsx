import { createBrowserRouter, Navigate } from 'react-router';
import { ProtectedRoute, PublicOnlyRoute } from './auth/route-guards';
import { AppLayout } from './components/AppLayout';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { BoardPage } from './pages/board/BoardPage';
import { BoardsPage } from './pages/BoardsPage';

/**
 * Guards are layout routes: they render <Outlet /> for their children or
 * redirect. Every page is under exactly one of them, so "is this page
 * protected?" is answered by where it sits in this tree — the same structural
 * idea as the server's per-branch access guards.
 */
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
          { path: '/boards/:boardId', element: <BoardPage /> },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);
