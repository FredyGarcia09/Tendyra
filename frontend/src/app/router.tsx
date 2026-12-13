import { Suspense, lazy, type ReactNode } from "react";
import { Navigate, RouterProvider, createBrowserRouter, useLocation } from "react-router";
import { Skeleton } from "@/design/components/ui";
import { useMe } from "@/lib/auth";
import { AppLayout } from "./AppLayout";

const LandingPage = lazy(() => import("@/features/landing"));
const LoginPage = lazy(() => import("@/features/auth/LoginPage"));
const RegisterPage = lazy(() => import("@/features/auth/RegisterPage"));
const CatalogPage = lazy(() => import("@/features/catalog"));
const DashboardPage = lazy(() => import("@/features/dashboard"));
const PosPage = lazy(() => import("@/features/pos"));
const InventoryPage = lazy(() => import("@/features/inventory"));
const OrdersPage = lazy(() => import("@/features/orders"));
const ConciergePage = lazy(() => import("@/features/concierge"));
const TeamPage = lazy(() => import("@/features/team"));
const SettingsPage = lazy(() => import("@/features/settings"));

function PageLoader() {
  return (
    <div className="mx-auto flex min-h-[50dvh] max-w-5xl flex-col justify-center gap-4 px-4 py-10">
      <Skeleton className="h-6 w-40" />
      <Skeleton className="h-12 w-3/4" />
      <div className="grid gap-4 sm:grid-cols-3">
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
    </div>
  );
}

function withSuspense(node: ReactNode) {
  return <Suspense fallback={<PageLoader />}>{node}</Suspense>;
}

function RequireAuth() {
  const { data: user, isLoading } = useMe();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-dvh bg-bg text-fg">
        <PageLoader />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <AppLayout />;
}

function RequireNonCashier({ children }: { children: ReactNode }) {
  const { data: user } = useMe();
  if (user?.role === "cashier") {
    return <Navigate to="/app" replace />;
  }
  return <>{children}</>;
}

const router = createBrowserRouter([
  { path: "/", element: withSuspense(<LandingPage />) },
  { path: "/login", element: withSuspense(<LoginPage />) },
  { path: "/register", element: withSuspense(<RegisterPage />) },
  { path: "/s/:slug", element: withSuspense(<CatalogPage />) },
  {
    path: "/app",
    element: <RequireAuth />,
    children: [
      { index: true, element: withSuspense(<DashboardPage />) },
      { path: "pos", element: withSuspense(<PosPage />) },
      { path: "inventory", element: <RequireNonCashier>{withSuspense(<InventoryPage />)}</RequireNonCashier> },
      { path: "orders", element: withSuspense(<OrdersPage />) },
      { path: "concierge", element: withSuspense(<ConciergePage />) },
      { path: "team", element: <RequireNonCashier>{withSuspense(<TeamPage />)}</RequireNonCashier> },
      { path: "settings", element: <RequireNonCashier>{withSuspense(<SettingsPage />)}</RequireNonCashier> },
    ],
  },
  { path: "*", element: <Navigate to="/" replace /> },
]);

export function AppRouter() {
  return <RouterProvider router={router} />;
}
