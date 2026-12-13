import { Suspense, lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { MotionConfig } from "motion/react";
import { Toaster } from "@/design/components/ui";
import { BusinessSwitcher } from "@/features/shared/BusinessSwitcher";
import { PanelLayout } from "@/features/panel/PanelLayout";
import { NotFoundPage } from "./NotFoundPage";
import { ScrollToTop } from "./ScrollToTop";

const LandingPage = lazy(() => import("@/features/landing/LandingPage"));
const AccessPage = lazy(() => import("@/features/access/AccessPage"));
const CatalogPage = lazy(() => import("@/features/catalog/CatalogPage"));
const DashboardPage = lazy(() => import("@/features/panel/DashboardPage"));
const PosPage = lazy(() => import("@/features/panel/PosPage"));
const InventoryPage = lazy(() => import("@/features/panel/InventoryPage"));
const OrdersPage = lazy(() => import("@/features/panel/OrdersPage"));
const StaffConciergePage = lazy(() => import("@/features/panel/StaffConciergePage"));

function RouteLoader() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-bg text-fg">
      <div className="flex items-center gap-2">
        <span className="size-2.5 rounded-full bg-accent" aria-hidden />
        <span className="font-display text-2xl">Tendyra</span>
      </div>
      <div className="flex h-10 items-end gap-1" aria-label="Cargando" role="status">
        {[0, 1, 2, 3, 4].map((bar) => (
          <span
            key={bar}
            className="w-1 origin-center animate-wave rounded-full bg-accent"
            style={{
              height: `${10 + (bar % 3) * 9}px`,
              animationDelay: `${bar * 120}ms`,
            }}
          />
        ))}
      </div>
    </div>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <ScrollToTop />
        <Suspense fallback={<RouteLoader />}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/acceso" element={<AccessPage />} />
            <Route path="/s/:slug" element={<CatalogPage />} />
            <Route path="/panel" element={<Navigate to="/acceso" replace />} />
            <Route path="/panel/:slug" element={<PanelLayout />}>
              <Route index element={<DashboardPage />} />
              <Route path="caja" element={<PosPage />} />
              <Route path="inventario" element={<InventoryPage />} />
              <Route path="ordenes" element={<OrdersPage />} />
              <Route path="concierge" element={<StaffConciergePage />} />
            </Route>
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
        <BusinessSwitcher />
        <Toaster />
      </BrowserRouter>
    </MotionConfig>
  );
}
