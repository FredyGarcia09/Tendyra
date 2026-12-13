import type {
  Business,
  DeliveryType,
  Order,
  OrderItem,
  PlaceOrderInput,
  Product,
} from "@/data/types";

export interface WaitEstimate {
  min: number;
  max: number;
  activeCount: number;
}

export function activeKitchenOrders(orders: Order[]): Order[] {
  return orders.filter((order) => order.status === "pendiente" || order.status === "en_preparacion");
}

export function estimateWait(
  business: Business,
  orders: Order[],
  deliveryType: DeliveryType = "recoger",
): WaitEstimate {
  const storeOrders = orders.filter((order) => order.businessSlug === business.slug);
  const activeCount = activeKitchenOrders(storeOrders).length;
  const deliveryBuffer = deliveryType === "domicilio" ? 10 : 0;
  const min = business.prepBaseMinutes + activeCount * business.prepMinutesPerOrder + deliveryBuffer;
  return { min, max: min + 6, activeCount };
}

export function nextOrderNumber(orders: Order[], business: Business): number {
  const numbers = orders
    .filter((order) => order.businessSlug === business.slug)
    .map((order) => order.number);
  const highest = numbers.length > 0 ? Math.max(...numbers) : business.orderStart - 1;
  return highest + 1;
}

export function deliveryFeeFor(
  business: Business,
  subtotalCents: number,
  deliveryType: DeliveryType,
): number {
  if (deliveryType !== "domicilio" || !business.deliveryEnabled) return 0;
  if (
    business.freeDeliveryThresholdCents !== null &&
    subtotalCents >= business.freeDeliveryThresholdCents
  ) {
    return 0;
  }
  return business.deliveryFeeCents;
}

export interface ResolvedTotals {
  items: OrderItem[];
  subtotalCents: number;
  deliveryFeeCents: number;
  totalCents: number;
  estimatedMinutes: number;
}

export function resolveOrderTotals(
  business: Business,
  products: Product[],
  orders: Order[],
  input: Pick<PlaceOrderInput, "items" | "deliveryType">,
): ResolvedTotals {
  const deliveryType = input.deliveryType ?? "recoger";
  const resolvedItems: OrderItem[] = [];

  for (const line of input.items) {
    const product = products.find(
      (item) => item.id === line.productId && item.businessSlug === business.slug,
    );
    if (!product) continue;
    const quantity = Math.max(1, Math.floor(line.quantity));
    resolvedItems.push({
      productId: product.id,
      name: product.name,
      quantity,
      unitPriceCents: product.priceCents,
      ...(line.notes?.trim() ? { notes: line.notes.trim() } : {}),
    });
  }

  const subtotalCents = resolvedItems.reduce(
    (sum, item) => sum + item.unitPriceCents * item.quantity,
    0,
  );
  const deliveryFeeCents = deliveryFeeFor(business, subtotalCents, deliveryType);
  const wait = estimateWait(business, orders, deliveryType);

  return {
    items: resolvedItems,
    subtotalCents,
    deliveryFeeCents,
    totalCents: subtotalCents + deliveryFeeCents,
    estimatedMinutes: wait.min,
  };
}

export function itemCount(order: Order): number {
  return order.items.reduce((sum, item) => sum + item.quantity, 0);
}

export function searchOrders(orders: Order[], query: string): Order[] {
  const term = query.trim().toLowerCase();
  if (!term) return orders;
  return orders.filter((order) => {
    const haystack = [
      String(order.number),
      order.customerName,
      order.customerPhone,
      order.address ?? "",
      order.items.map((item) => item.name).join(" "),
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(term);
  });
}
