import type { Business, Order, Product } from "@/data/types";
import { addDays, startOfDay } from "@/lib/date";
import { estimateWait, type WaitEstimate } from "@/lib/orders";

export type RangeKey = "hoy" | "7d" | "30d";

export const RANGE_LABELS: Record<RangeKey, string> = {
  hoy: "Hoy",
  "7d": "7 días",
  "30d": "30 días",
};

const PAID_STATUSES = new Set(["en_preparacion", "lista", "entregada"]);

export interface TopProduct {
  productId: string;
  name: string;
  quantity: number;
  revenueCents: number;
}

export interface SalesPoint {
  label: string;
  revenueCents: number;
}

export interface BusinessMetrics {
  revenueCents: number;
  paidOrders: number;
  orderCount: number;
  avgTicketCents: number;
  pendingCount: number;
  preparingCount: number;
  readyCount: number;
  deliveredCount: number;
  cancelledCount: number;
  itemsSold: number;
  topProducts: TopProduct[];
  series: SalesPoint[];
  lowStockCount: number;
  wait: WaitEstimate;
}

function rangeStart(range: RangeKey, now = new Date()): Date {
  if (range === "hoy") return startOfDay(now);
  if (range === "7d") return addDays(startOfDay(now), -6);
  return addDays(startOfDay(now), -29);
}

export function ordersForBusiness(orders: Order[], slug: string): Order[] {
  return orders.filter((order) => order.businessSlug === slug);
}

function inRange(order: Order, start: Date, end: Date): boolean {
  const date = new Date(order.createdAt);
  return date >= start && date <= end;
}

function buildSeries(orders: Order[], range: RangeKey, now: Date): SalesPoint[] {
  if (range === "hoy") {
    const starts = [10, 12, 14, 16, 18, 20, 22];
    const points = starts.map((hour) => ({
      label: `${String(hour).padStart(2, "0")}–${String(hour + 2).padStart(2, "0")}`,
      revenueCents: 0,
    }));
    for (const order of orders) {
      if (!PAID_STATUSES.has(order.status)) continue;
      const hour = new Date(order.createdAt).getHours();
      const index = Math.max(0, Math.min(points.length - 1, Math.floor((hour - 10) / 2)));
      const point = points[index];
      if (point) point.revenueCents += order.totalCents;
    }
    return points;
  }

  if (range === "7d") {
    const points: SalesPoint[] = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const day = addDays(startOfDay(now), -offset);
      points.push({
        label: day.toLocaleDateString("es-MX", { weekday: "short" }).replace(".", ""),
        revenueCents: 0,
      });
    }
    for (const order of orders) {
      if (!PAID_STATUSES.has(order.status)) continue;
      const diff = Math.round(
        (startOfDay(new Date(order.createdAt)).getTime() - addDays(startOfDay(now), -6).getTime()) /
          86_400_000,
      );
      const point = points[diff];
      if (point) point.revenueCents += order.totalCents;
    }
    return points;
  }

  const points: SalesPoint[] = [];
  for (let bucket = 5; bucket >= 0; bucket -= 1) {
    const bucketStart = addDays(startOfDay(now), -(bucket * 5 + 4));
    points.push({
      label: bucketStart.toLocaleDateString("es-MX", { day: "numeric", month: "short" }).replace(".", ""),
      revenueCents: 0,
    });
  }
  for (const order of orders) {
    if (!PAID_STATUSES.has(order.status)) continue;
    const daysAgo = Math.floor(
      (startOfDay(now).getTime() - startOfDay(new Date(order.createdAt)).getTime()) / 86_400_000,
    );
    if (daysAgo < 0 || daysAgo > 29) continue;
    const index = points.length - 1 - Math.floor(daysAgo / 5);
    const point = points[index];
    if (point) point.revenueCents += order.totalCents;
  }
  return points;
}

export function getBusinessMetrics(
  business: Business,
  products: Product[],
  allOrders: Order[],
  range: RangeKey,
  now = new Date(),
): BusinessMetrics {
  const start = rangeStart(range, now);
  const orders = ordersForBusiness(allOrders, business.slug);
  const scoped = orders.filter((order) => inRange(order, start, now));
  const active = scoped.filter((order) => order.status !== "cancelada");
  const paid = scoped.filter((order) => PAID_STATUSES.has(order.status));

  const revenueCents = paid.reduce((sum, order) => sum + order.totalCents, 0);
  const itemsSold = paid.reduce(
    (sum, order) => sum + order.items.reduce((lineSum, item) => lineSum + item.quantity, 0),
    0,
  );

  const productMap = new Map<string, TopProduct>();
  for (const order of paid) {
    for (const item of order.items) {
      const current = productMap.get(item.productId);
      if (current) {
        current.quantity += item.quantity;
        current.revenueCents += item.unitPriceCents * item.quantity;
      } else {
        productMap.set(item.productId, {
          productId: item.productId,
          name: item.name,
          quantity: item.quantity,
          revenueCents: item.unitPriceCents * item.quantity,
        });
      }
    }
  }

  const storeProducts = products.filter((product) => product.businessSlug === business.slug);

  return {
    revenueCents,
    paidOrders: paid.length,
    orderCount: active.length,
    avgTicketCents: paid.length > 0 ? Math.round(revenueCents / paid.length) : 0,
    pendingCount: orders.filter((order) => order.status === "pendiente").length,
    preparingCount: orders.filter((order) => order.status === "en_preparacion").length,
    readyCount: orders.filter((order) => order.status === "lista").length,
    deliveredCount: orders.filter((order) => order.status === "entregada").length,
    cancelledCount: orders.filter((order) => order.status === "cancelada").length,
    itemsSold,
    topProducts: [...productMap.values()]
      .sort((a, b) => b.quantity - a.quantity || b.revenueCents - a.revenueCents)
      .slice(0, 5),
    series: buildSeries(scoped, range, now),
    lowStockCount: storeProducts.filter(
      (product) =>
        product.available &&
        product.trackStock &&
        product.stock <= product.lowStockThreshold,
    ).length,
    wait: estimateWait(business, orders),
  };
}
