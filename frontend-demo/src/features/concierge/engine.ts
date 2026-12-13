import type {
  Business,
  Category,
  ChatDraft,
  ChatMemory,
  DeliveryType,
  Order,
  Product,
} from "@/data/types";
import { DELIVERY_LABELS, ORDER_STATUS_LABELS } from "@/data/types";
import { placeOrder } from "@/data/store";
import { formatMoney } from "@/lib/money";
import { estimateWait, resolveOrderTotals } from "@/lib/orders";
import { getBusinessMetrics } from "@/lib/metrics";

const STOPWORDS = new Set([
  "de",
  "del",
  "la",
  "el",
  "los",
  "las",
  "un",
  "una",
  "unos",
  "unas",
  "y",
  "o",
  "con",
  "sin",
  "para",
  "por",
  "al",
  "en",
  "que",
  "mi",
  "mis",
  "me",
  "te",
  "se",
  "su",
  "sus",
  "es",
  "son",
  "hay",
  "tiene",
  "tienen",
  "quiero",
  "quisiera",
  "favor",
  "hola",
  "gracias",
]);

const GENERIC = new Set([
  "pizza",
  "pizzas",
  "taco",
  "tacos",
  "cafe",
  "cafes",
  "agua",
  "aguas",
  "cerveza",
  "cervezas",
  "orden",
  "ordenes",
  "vaso",
  "vasos",
  "botella",
  "botellas",
  "pieza",
  "piezas",
  "rebanada",
  "rebanadas",
  "camisa",
  "camisas",
  "vestido",
  "vestidos",
  "pantalon",
  "pantalones",
  "falda",
  "faldas",
  "bolsa",
  "bolsas",
  "pan",
  "tarta",
  "postre",
  "postres",
  "bebida",
  "bebidas",
  "complemento",
  "complementos",
  "producto",
  "productos",
  "casa",
  "especialidad",
  "clasica",
  "clasicas",
  "artesanal",
  "hecha",
  "hecho",
  "mano",
]);

const NUMBER_WORDS: Record<string, number> = {
  un: 1,
  una: 1,
  uno: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
  diez: 10,
};

export interface CustomerReplyInput {
  text: string;
  business: Business;
  products: Product[];
  categories: Category[];
  orders: Order[];
  memory: ChatMemory;
}

export interface CustomerReply {
  reply: string;
  memory: ChatMemory;
  createdOrder: Order | null;
}

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(value: string): string[] {
  return normalize(value)
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 1);
}

function singular(token: string): string {
  if (token.length > 4 && token.endsWith("es")) return token.slice(0, -2);
  if (token.length > 3 && token.endsWith("s")) return token.slice(0, -1);
  return token;
}

function messageTokens(value: string): Set<string> {
  return new Set(tokenize(value).map(singular));
}

function productTokens(product: Product): string[] {
  return tokenize(product.name)
    .map(singular)
    .filter((token) => token.length >= 3 && !STOPWORDS.has(token));
}

function matchScore(product: Product, normalized: string, tokens: Set<string>): number {
  let score = 0;
  const full = normalize(product.name);
  if (normalized.includes(full)) score += 30;
  for (const token of productTokens(product)) {
    if (!tokens.has(token)) continue;
    score += GENERIC.has(token) ? 1 : token.length + 3;
  }
  if (product.featured) score += 0.5;
  return score;
}

function matchProducts(
  normalized: string,
  products: Product[],
  limit = 4,
): Array<{ product: Product; score: number }> {
  const tokens = messageTokens(normalized);
  return products
    .map((product) => ({ product, score: matchScore(product, normalized, tokens) }))
    .filter((entry) => entry.score > 1)
    .sort((a, b) => b.score - a.score || a.product.name.localeCompare(b.product.name))
    .slice(0, limit);
}

function productAvailable(product: Product): boolean {
  return product.available && (!product.trackStock || product.stock > 0);
}

function productLine(product: Product): string {
  const availability = productAvailable(product)
    ? ""
    : product.trackStock && product.stock <= 0
      ? " · agotado por hoy"
      : " · no disponible por hoy";
  return `• ${product.name} — ${formatMoney(product.priceCents)}${availability}`;
}

function featuredProducts(products: Product[]): Product[] {
  const available = products.filter(productAvailable);
  const featured = available.filter((product) => product.featured);
  return (featured.length >= 2 ? featured : available).slice(0, 3);
}

function parseQuantity(segment: string): number {
  const match = segment.match(/\b(\d{1,2}|un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\b/);
  if (!match) return 1;
  const raw = match[1] ?? "";
  const numeric = Number(raw);
  if (!Number.isNaN(numeric) && numeric > 0) return Math.min(20, Math.floor(numeric));
  return NUMBER_WORDS[raw] ?? 1;
}

function parseOrderItems(
  normalized: string,
  products: Product[],
): { items: ChatDraft["items"]; unavailable: string[]; adjusted: string[] } {
  const segments = normalized
    .split(/\s+(?:y|e|mas)\s+|,|;|\+| y /)
    .map((segment) => segment.trim())
    .filter(Boolean);
  const items: ChatDraft["items"] = [];
  const unavailable: string[] = [];
  const adjusted: string[] = [];

  for (const segment of segments) {
    const matches = matchProducts(segment, products, 1);
    const best = matches[0];
    if (!best) continue;
    const requested = parseQuantity(segment);
    const product = best.product;
    if (!productAvailable(product)) {
      unavailable.push(product.name);
      continue;
    }
    const max = product.trackStock ? product.stock : 99;
    const quantity = Math.min(requested, max);
    if (quantity < requested) adjusted.push(product.name);
    const existing = items.find((item) => item.productId === product.id);
    if (existing) {
      existing.quantity = Math.min(max, existing.quantity + quantity);
    } else {
      items.push({ productId: product.id, quantity });
    }
  }

  return { items, unavailable, adjusted };
}

function mergeDraftItems(
  current: ChatDraft["items"],
  incoming: ChatDraft["items"],
  products: Product[],
): ChatDraft["items"] {
  const merged = current.map((item) => ({ ...item }));
  for (const line of incoming) {
    const product = products.find((item) => item.id === line.productId);
    const max = product?.trackStock ? product.stock : 99;
    const existing = merged.find((item) => item.productId === line.productId);
    if (existing) {
      existing.quantity = Math.min(max, existing.quantity + line.quantity);
    } else {
      merged.push({ ...line });
    }
  }
  return merged;
}

interface DraftSummary {
  text: string;
  subtotalCents: number;
  deliveryFeeCents: number;
  totalCents: number;
  estimatedMinutes: number;
}

function draftSummary(
  business: Business,
  products: Product[],
  orders: Order[],
  draft: ChatDraft,
): DraftSummary | null {
  const items = draft.items
    .map((line) => {
      const product = products.find((item) => item.id === line.productId);
      return product ? { product, quantity: line.quantity } : null;
    })
    .filter((entry): entry is { product: Product; quantity: number } => entry !== null);

  if (items.length === 0) return null;
  const totals = resolveOrderTotals(business, products, orders, {
    items: draft.items,
    deliveryType: draft.deliveryType ?? "recoger",
  });
  const lines = items.map(
    ({ product, quantity }) =>
      `${quantity} × ${product.name} — ${formatMoney(product.priceCents * quantity)}`,
  );
  const delivery =
    draft.deliveryType === "domicilio"
      ? `A domicilio${totals.deliveryFeeCents === 0 ? " · envío sin costo" : ` · envío ${formatMoney(totals.deliveryFeeCents)}`}`
      : "Recoger en sucursal";
  const text = [
    ...lines,
    "",
    `Subtotal: ${formatMoney(totals.subtotalCents)}`,
    delivery,
    `Total: ${formatMoney(totals.totalCents)}`,
  ].join("\n");
  return {
    text,
    subtotalCents: totals.subtotalCents,
    deliveryFeeCents: totals.deliveryFeeCents,
    totalCents: totals.totalCents,
    estimatedMinutes: totals.estimatedMinutes,
  };
}

function isAffirmative(normalized: string): boolean {
  return /^(si|claro|confirmo|confirma|dale|va|de acuerdo|correcto|adelante|asi es|por supuesto)\b/.test(
    normalized,
  );
}

function isNegative(normalized: string): boolean {
  return /^(no|mejor no|todavia no|espera|esperate|cancela|olvidalo)\b/.test(normalized);
}

function extractPhone(text: string): string | null {
  const groups = text.match(/(?:\+?52)?[\s-]?(\d[\s-]?){9,12}/g);
  if (!groups) return null;
  for (const group of groups) {
    const digits = group.replace(/\D/g, "");
    const local = digits.slice(-10);
    if (local.length === 10) {
      return `${local.slice(0, 2)} ${local.slice(2, 6)} ${local.slice(6)}`;
    }
  }
  return null;
}

function cleanName(text: string): string {
  return text
    .replace(/^(me llamo|soy|a nombre de|mi nombre es)\s+/i, "")
    .replace(/\s+/g, " ")
    .replace(/[.!,;]+$/g, "")
    .trim();
}

function formatOrderStatus(order: Order, business: Business, orders: Order[]): string {
  const wait = estimateWait(business, orders, order.deliveryType);
  const items = order.items
    .map((item) => `• ${item.quantity} × ${item.name}`)
    .join("\n");
  const lines = [
    `Tu pedido #${order.number} está ${ORDER_STATUS_LABELS[order.status].toLowerCase()}.`,
  ];

  if (order.status === "pendiente") {
    lines.push("La sucursal todavía debe aprobarlo. En cuanto lo haga, comenzará la preparación.");
  } else if (order.status === "en_preparacion") {
    lines.push("Ya está en cocina. Te avisaremos cuando esté listo.");
  } else if (order.status === "lista") {
    lines.push(
      order.deliveryType === "domicilio"
        ? "Ya está listo y está por salir a reparto."
        : "Ya puedes pasar a recogerlo por la sucursal.",
    );
  } else if (order.status === "entregada") {
    lines.push("El pedido ya fue entregado. ¡Gracias por tu visita!");
  } else if (order.status === "cancelada") {
    lines.push("El pedido fue cancelado. Si quieres, puedo ayudarte a preparar uno nuevo.");
  }

  lines.push("", items, "", `Total: ${formatMoney(order.totalCents)}`);
  lines.push(`Entrega: ${DELIVERY_LABELS[order.deliveryType]}`);
  if (order.address) lines.push(`Dirección: ${order.address}`);
  if (order.status !== "cancelada" && order.status !== "entregada") {
    lines.push(`Tiempo estimado: ${wait.min}–${wait.max} min.`);
  }
  return lines.join("\n");
}

function findOrderForStatus(
  normalized: string,
  orders: Order[],
  memory: ChatMemory,
): Order | null {
  const numberMatch = normalized.match(/#?\b(\d{3,5})\b/);
  if (numberMatch?.[1]) {
    const number = Number(numberMatch[1]);
    const byNumber = orders.find((order) => order.number === number);
    if (byNumber) return byNumber;
  }

  const phone = extractPhone(normalized);
  if (phone) {
    const digits = phone.replace(/\D/g, "");
    const byPhone = orders.find(
      (order) => order.customerPhone.replace(/\D/g, "").slice(-10) === digits,
    );
    if (byPhone) return byPhone;
  }

  if (memory.lastOrderNumber !== null) {
    const byMemory = orders.find((order) => order.number === memory.lastOrderNumber);
    if (byMemory) return byMemory;
  }

  return null;
}

function isStatusQuestion(normalized: string): boolean {
  return (
    /^(estado|mi pedido|mi orden|como va|ya esta|ya estuvo|donde esta|cuando estara|sigue mi|consultar pedido)\b/.test(
      normalized,
    ) ||
    /\b(estado de mi pedido|estado de la orden|mi pedido|mi orden|ya esta listo|como va mi)\b/.test(
      normalized,
    ) ||
    /^\d{3,5}$/.test(normalized)
  );
}

function looksLikeQuestion(normalized: string): boolean {
  return (
    normalized.includes("?") ||
    /^(que|cuanto|cuanta|cuantos|cuantas|tienen|tiene|puedo|como|donde|cuando|cual|cuales|hay|me recomiendas|me puedes)\b/.test(
      normalized,
    )
  );
}

function storeInfo(business: Business, orders: Order[]): string {
  const wait = estimateWait(business, orders);
  const delivery = business.deliveryEnabled
    ? `Hacemos entregas a domicilio con un costo de ${formatMoney(business.deliveryFeeCents)}${
        business.freeDeliveryThresholdCents !== null
          ? ` y envío sin costo en compras desde ${formatMoney(business.freeDeliveryThresholdCents)}`
          : ""
      }.`
    : "Por ahora no tenemos servicio a domicilio; puedes recoger en la sucursal.";
  return [
    `${business.name} está ${business.open ? "abierto ahora" : "cerrado en este momento"}.`,
    `Horario: ${business.hours}. ${business.closingNote}.`,
    `Dirección: ${business.address}.`,
    `Teléfono: ${business.phone}.`,
    delivery,
    `Tiempo estimado de preparación: ${wait.min}–${wait.max} min, según la cocina.`,
  ].join("\n");
}

function finalizeOrder(
  business: Business,
  draft: ChatDraft,
  orders: Order[],
): CustomerReply {
  const missingName = !draft.customerName;
  const missingPhone = !draft.customerPhone;
  if (missingName || missingPhone) {
    const memory: ChatMemory = {
      stage: missingName ? "nombre" : "telefono",
      draft,
      lastOrderNumber: null,
    };
    return {
      reply: missingName
        ? "Solo me falta el nombre de quien recibe el pedido."
        : "Solo me falta un teléfono de contacto para avisarte cuando esté listo.",
      memory,
      createdOrder: null,
    };
  }

  const order = placeOrder({
    businessSlug: business.slug,
    items: draft.items,
    channel: "concierge",
    status: "pendiente",
    deliveryType: draft.deliveryType ?? "recoger",
    customerName: draft.customerName,
    customerPhone: draft.customerPhone,
    ...(draft.address ? { address: draft.address } : {}),
    ...(draft.notes ? { notes: draft.notes } : {}),
  });

  if (!order) {
    return {
      reply:
        "No pude registrar el pedido porque una de las piezas se agotó. Cuéntame si quieres elegir otra opción del menú.",
      memory: { stage: "idle", draft: null, lastOrderNumber: null },
      createdOrder: null,
    };
  }

  const wait = estimateWait(business, [order, ...orders], order.deliveryType);
  const reply = [
    `Listo, ${draft.customerName}. Tu pedido #${order.number} quedó registrado.`,
    "",
    `Total: ${formatMoney(order.totalCents)}`,
    `Entrega: ${DELIVERY_LABELS[order.deliveryType]}${draft.address ? ` · ${draft.address}` : ""}`,
    `Tiempo estimado: ${wait.min}–${wait.max} min.`,
    "",
    "El pedido está pendiente de confirmación por la sucursal. En cuanto lo aprueben, comenzará la preparación y el estado cambiará a En preparación.",
    "Puedes preguntarme por el estado de tu pedido en cualquier momento.",
  ].join("\n");

  return {
    reply,
    memory: { stage: "idle", draft: null, lastOrderNumber: order.number },
    createdOrder: order,
  };
}

function replySummary(
  business: Business,
  products: Product[],
  orders: Order[],
  draft: ChatDraft,
): string {
  const summary = draftSummary(business, products, orders, draft);
  if (!summary) return "Tu pedido está vacío. ¿Qué te gustaría ordenar?";
  return [
    "Este es tu pedido:",
    "",
    summary.text,
    "",
    `Tiempo estimado: ${summary.estimatedMinutes}–${summary.estimatedMinutes + 6} min.`,
  ].join("\n");
}

function orderFlowReply(
  input: CustomerReplyInput,
  memory: ChatMemory,
  normalized: string,
): CustomerReply | null {
  const { business, products, orders } = input;
  const stage = memory.stage;
  let draft = memory.draft;

  if (stage === "entrega") {
    if (/\b(domicilio|envio|enviar|reparto|a mi casa)\b/.test(normalized)) {
      if (!business.deliveryEnabled) {
        draft = { ...(draft ?? { items: [] }), deliveryType: "recoger" };
        return {
          reply:
            "En este momento el servicio a domicilio no está disponible. Puedo dejar tu pedido para recoger en sucursal. ¿A nombre de quién lo registro?",
          memory: { stage: "nombre", draft, lastOrderNumber: null },
          createdOrder: null,
        };
      }
      draft = { ...(draft ?? { items: [] }), deliveryType: "domicilio" };
      return {
        reply: `${replySummary(business, products, orders, draft)}\n\n¿A nombre de quién registro el pedido?`,
        memory: { stage: "nombre", draft, lastOrderNumber: null },
        createdOrder: null,
      };
    }

    if (/\b(recoger|sucursal|paso por|para llevar|local)\b/.test(normalized)) {
      draft = { ...(draft ?? { items: [] }), deliveryType: "recoger" };
      return {
        reply: `${replySummary(business, products, orders, draft)}\n\n¿A nombre de quién registro el pedido?`,
        memory: { stage: "nombre", draft, lastOrderNumber: null },
        createdOrder: null,
      };
    }

    if (looksLikeQuestion(normalized)) {
      if (/\b(cuanto|total|pagar|precio)\b/.test(normalized)) {
        return {
          reply: `${replySummary(business, products, orders, draft ?? { items: [] })}\n\n¿Lo quieres para recoger en sucursal o a domicilio?`,
          memory,
          createdOrder: null,
        };
      }
      if (/\b(tarda|tiempo|demora|listo)\b/.test(normalized)) {
        const wait = estimateWait(business, orders);
        return {
          reply: `El tiempo estimado es de ${wait.min}–${wait.max} min. ${wait.activeCount} pedido${wait.activeCount === 1 ? "" : "s"} activo${wait.activeCount === 1 ? "" : "s"} en cocina.\n\n¿Lo quieres para recoger en sucursal o a domicilio?`,
          memory,
          createdOrder: null,
        };
      }
    }

    return {
      reply: "¿Lo quieres para recoger en sucursal o a domicilio?",
      memory,
      createdOrder: null,
    };
  }

  if (stage === "nombre") {
    const phone = extractPhone(input.text);
    let name = phone
      ? cleanName(input.text.replace(phone, "").replace(/\d/g, ""))
      : cleanName(input.text);
    if (!name || name.length > 70) name = "Cliente";
    draft = {
      ...(draft ?? { items: [] }),
      customerName: name,
      ...(phone ? { customerPhone: phone } : {}),
    };

    if (phone) {
      if (draft.deliveryType === "domicilio" && !draft.address) {
        return {
          reply: "Anotado. ¿A qué dirección lo enviamos?",
          memory: { stage: "direccion", draft, lastOrderNumber: null },
          createdOrder: null,
        };
      }
      return {
        reply: `${replySummary(business, products, orders, draft)}\n\n¿Confirmo tu pedido? Responde “sí” para enviarlo a la sucursal.`,
        memory: { stage: "confirmacion", draft, lastOrderNumber: null },
        createdOrder: null,
      };
    }

    return {
      reply: `Gracias, ${name}. ¿Cuál es tu teléfono de contacto?`,
      memory: { stage: "telefono", draft, lastOrderNumber: null },
      createdOrder: null,
    };
  }

  if (stage === "telefono") {
    const phone = extractPhone(input.text);
    if (!phone) {
      if (/\b(sin telefono|omitir|saltar|luego)\b/.test(normalized)) {
        draft = { ...(draft ?? { items: [] }), customerPhone: "Sin teléfono" };
        if (draft.deliveryType === "domicilio" && !draft.address) {
          return {
            reply: "De acuerdo. ¿A qué dirección lo enviamos?",
            memory: { stage: "direccion", draft, lastOrderNumber: null },
            createdOrder: null,
          };
        }
        return {
          reply: `${replySummary(business, products, orders, draft)}\n\n¿Confirmo tu pedido? Responde “sí” para enviarlo a la sucursal.`,
          memory: { stage: "confirmacion", draft, lastOrderNumber: null },
          createdOrder: null,
        };
      }
      return {
        reply: "Escribe un teléfono de 10 dígitos para poder avisarte cuando el pedido esté listo.",
        memory,
        createdOrder: null,
      };
    }
    draft = { ...(draft ?? { items: [] }), customerPhone: phone };
    if (draft.deliveryType === "domicilio" && !draft.address) {
      return {
        reply: "Gracias. ¿A qué dirección lo enviamos?",
        memory: { stage: "direccion", draft, lastOrderNumber: null },
        createdOrder: null,
      };
    }
    return {
      reply: `${replySummary(business, products, orders, draft)}\n\n¿Confirmo tu pedido? Responde “sí” para enviarlo a la sucursal.`,
      memory: { stage: "confirmacion", draft, lastOrderNumber: null },
      createdOrder: null,
    };
  }

  if (stage === "direccion") {
    if (looksLikeQuestion(normalized)) {
      return {
        reply: "¿A qué dirección enviamos tu pedido? Puedo anotar calle, número y referencias.",
        memory,
        createdOrder: null,
      };
    }
    draft = { ...(draft ?? { items: [] }), address: input.text.trim() };
    return {
      reply: `${replySummary(business, products, orders, draft)}\n\n¿Confirmo tu pedido? Responde “sí” para enviarlo a la sucursal.`,
      memory: { stage: "confirmacion", draft, lastOrderNumber: null },
      createdOrder: null,
    };
  }

  return null;
}

export function respondToCustomer(input: CustomerReplyInput): CustomerReply {
  const normalized = normalize(input.text);
  const memory = input.memory;
  const { business, products, categories, orders } = input;

  if (!normalized) {
    return {
      reply: "Estoy aquí para ayudarte con el menú, tu pedido o los tiempos de entrega.",
      memory,
      createdOrder: null,
    };
  }

  // Cancelar un pedido en construcción.
  if (memory.stage !== "idle" && /\b(cancela|cancelar|olvidalo|olvidar|mejor no)\b/.test(normalized)) {
    return {
      reply: "Entendido, descarté el pedido en preparación. Si quieres empezar de nuevo, dime qué te gustaría ordenar.",
      memory: { stage: "idle", draft: null, lastOrderNumber: memory.lastOrderNumber },
      createdOrder: null,
    };
  }

  // Confirmación final del pedido.
  if (memory.stage === "confirmacion" && memory.draft) {
    if (isAffirmative(normalized)) {
      return finalizeOrder(business, memory.draft, orders);
    }
    if (isNegative(normalized)) {
      return {
        reply: "No hay problema, no registré nada. Puedo ayudarte con otra cosa o ajustar tu pedido.",
        memory: { stage: "idle", draft: null, lastOrderNumber: memory.lastOrderNumber },
        createdOrder: null,
      };
    }
    if (looksLikeQuestion(normalized)) {
      if (/\b(estado|mi pedido|mi orden)\b/.test(normalized)) {
        const order = findOrderForStatus(normalized, orders, memory);
        return {
          reply: order
            ? formatOrderStatus(order, business, orders)
            : "Todavía no has confirmado este pedido. Responde “sí” para registrarlo o dime si quieres cambiarlo.",
          memory,
          createdOrder: null,
        };
      }
      return {
        reply: `${replySummary(business, products, orders, memory.draft)}\n\n¿Confirmo tu pedido? Responde “sí” para enviarlo a la sucursal, o dime “cancela” para descartarlo.`,
        memory,
        createdOrder: null,
      };
    }
    return {
      reply: "Solo necesito que me digas “sí” para registrar el pedido, o “cancela” para descartarlo.",
      memory,
      createdOrder: null,
    };
  }

  // Estado de un pedido.
  if (isStatusQuestion(normalized)) {
    const order = findOrderForStatus(normalized, orders, memory);
    if (order) {
      return {
        reply: formatOrderStatus(order, business, orders),
        memory: { ...memory, lastOrderNumber: order.number },
        createdOrder: null,
      };
    }
    return {
      reply:
        "Puedo revisar el estado de tu pedido. Compárteme el número de pedido (por ejemplo, 1044) o el teléfono con el que lo registraste.",
      memory,
      createdOrder: null,
    };
  }

  // Información de la tienda y entregas.
  if (
    /\b(horario|abierto|cerrado|abren|cierran|direccion|donde estan|telefono|contacto|envio|domicilio|entrega a domicilio)\b/.test(
      normalized,
    ) &&
    memory.stage === "idle" &&
    !isOrderIntent(normalized)
  ) {
    return { reply: storeInfo(business, orders), memory, createdOrder: null };
  }

  if (
    memory.stage === "idle" &&
    !isOrderIntent(normalized) &&
    /\b(pago|pagar|tarjeta|efectivo|transferencia)\b/.test(normalized)
  ) {
    return {
      reply:
        "El pago se realiza al recibir o recoger tu pedido. Aceptamos efectivo, tarjeta y transferencia; no cobramos en línea.",
      memory,
      createdOrder: null,
    };
  }

  // Tiempo de preparación.
  if (
    /\b(tarda|tiempo|demora|cuanto tarda|estimado|cuando estara listo|reparto)\b/.test(normalized)
  ) {
    const pickup = estimateWait(business, orders, "recoger");
    const delivery = estimateWait(business, orders, "domicilio");
    const lines = [
      business.open
        ? `Ahora mismo el tiempo estimado es de ${pickup.min}–${pickup.max} min para recoger.`
        : `${business.name} está cerrado en este momento. Horario: ${business.hours}.`,
    ];
    if (business.deliveryEnabled) {
      lines.push(`A domicilio, considera ${delivery.min}–${delivery.max} min.`);
    }
    lines.push(
      `Tenemos ${pickup.activeCount} pedido${pickup.activeCount === 1 ? "" : "s"} activo${pickup.activeCount === 1 ? "" : "s"} en cocina.`,
    );
    if (memory.draft) {
      lines.push("", "Tu pedido en preparación:", draftSummary(business, products, orders, memory.draft)?.text ?? "");
    }
    return { reply: lines.filter(Boolean).join("\n"), memory, createdOrder: null };
  }

  // Precio de un producto.
  if (/\b(cuanto cuesta|cuanto vale|precio|cuesta|vale|costo)\b/.test(normalized)) {
    const matches = matchProducts(normalized, products, 4);
    if (matches.length > 0) {
      return {
        reply: [
          "Estos son los precios que tengo en el catálogo:",
          "",
          ...matches.map(({ product }) => productLine(product)),
          "",
          "Los precios ya incluyen impuestos. ¿Quieres que agregue algo a tu pedido?",
        ].join("\n"),
        memory,
        createdOrder: null,
      };
    }
    const cheapest = products
      .filter(productAvailable)
      .slice()
      .sort((a, b) => a.priceCents - b.priceCents)
      .slice(0, 4);
    return {
      reply: [
        "Dime el nombre del producto y te comparto su precio. Algunas opciones accesibles:",
        "",
        ...cheapest.map(productLine),
      ].join("\n"),
      memory,
      createdOrder: null,
    };
  }

  // Ingredientes o detalles de una pieza.
  if (/\b(lleva|ingredientes|contiene|que tiene|de que esta hecho|material|tela|tallas?)\b/.test(normalized)) {
    const matches = matchProducts(normalized, products, 3);
    if (matches.length > 0) {
      return {
        reply: matches
          .map(({ product }) => {
            const details =
              product.ingredients.length > 0
                ? `Ingredientes: ${product.ingredients.join(", ")}.`
                : product.specs.length > 0
                  ? `Detalles: ${product.specs.join(" · ")}.`
                  : "Puedo confirmar los detalles con la sucursal.";
            return `${product.name} — ${formatMoney(product.priceCents)}\n${product.description}\n${details}`;
          })
          .join("\n\n"),
        memory,
        createdOrder: null,
      };
    }
    if (/\btallas?\b/.test(normalized)) {
      const withSizes = products.filter((product) =>
        product.specs.some((spec) => normalize(spec).includes("talla")),
      );
      return {
        reply: `Manejamos tallas en la mayoría de las prendas. Por ejemplo:\n\n${withSizes
          .slice(0, 5)
          .map((product) => `• ${product.name} — ${product.specs.join(" · ")}`)
          .join("\n")}\n\nDime qué prenda te interesa y te confirmo disponibilidad.`,
        memory,
        createdOrder: null,
      };
    }
    return {
      reply:
        "Dime el nombre del producto y te comparto sus ingredientes o detalles. Por ejemplo: “¿Qué lleva la pizza La Fogata?”",
      memory,
      createdOrder: null,
    };
  }

  // Opciones vegetarianas, veganas o picantes.
  if (/\b(vegetarian|vegan|sin gluten|picante|sin lacteos?)\b/.test(normalized)) {
    const tag = normalized.includes("vegan")
      ? "vegano"
      : normalized.includes("vegetarian")
        ? "vegetariano"
        : normalized.includes("picante")
          ? "picante"
          : "sin gluten";
    const matches = products.filter(
      (product) =>
        productAvailable(product) &&
        product.tags.some((item) => normalize(item).includes(tag)),
    );
    if (matches.length > 0) {
      return {
        reply: [
          `Sí tenemos opciones ${tag === "sin gluten" ? "sin gluten" : tag + "s"}:`,
          "",
          ...matches.slice(0, 6).map(productLine),
          "",
          "¿Te gustaría que agregue alguna a tu pedido?",
        ].join("\n"),
        memory,
        createdOrder: null,
      };
    }
    return {
      reply:
        tag === "sin gluten"
          ? "No etiquetamos opciones sin gluten en el catálogo. La sucursal puede confirmar ingredientes y preparación antes de que apruebes un pedido."
          : `Hoy no tengo una opción marcada como ${tag}. Puedo recomendarte alternativas del menú si me dices qué te apetece.`,
      memory,
      createdOrder: null,
    };
  }

  // Novedades del catálogo.
  if (
    !isOrderIntent(normalized) &&
    /\b(nuevo|nueva|nuevos|nuevas|recien llegado|recien llegada)\b/.test(normalized)
  ) {
    const fresh = products.filter(
      (product) =>
        productAvailable(product) && product.tags.some((tag) => normalize(tag) === "nuevo"),
    );
    if (fresh.length > 0) {
      return {
        reply: [
          "Estas son las novedades que tengo disponibles:",
          "",
          ...fresh.slice(0, 6).map(
            (product) =>
              `• ${product.name} — ${formatMoney(product.priceCents)}\n  ${product.description}`,
          ),
          "",
          "¿Quieres que te cuente más de alguna o la agrego a tu pedido?",
        ].join("\n"),
        memory,
        createdOrder: null,
      };
    }
  }

  // Recomendaciones.
  if (/\b(recomienda|recomendacion|recomiendas|sugerencia|sugiere|favorito|popular|lo mejor|que me conviene)\b/.test(normalized)) {
    const picks = featuredProducts(products);
    return {
      reply: [
        `Estas son mis recomendaciones de ${business.shortName}:`,
        "",
        ...picks.map(
          (product) =>
            `• ${product.name} — ${formatMoney(product.priceCents)}\n  ${product.description}`,
        ),
        "",
        "Dime cuál te interesa y la agrego a tu pedido.",
      ].join("\n"),
      memory,
      createdOrder: null,
    };
  }

  // Categorías o menú.
  if (
    !isOrderIntent(normalized) &&
    (/\b(menu|catalogo|que tienen|opciones|categorias|productos|que venden|que hay)\b/.test(normalized) ||
      categories.some((category) => normalized.includes(normalize(category.name))))
  ) {
    const mentioned = categories.filter(
      (category) =>
        normalized.includes(normalize(category.name)) ||
        tokenize(category.name).some((token) => messageTokens(normalized).has(singular(token))),
    );
    const relevant = mentioned.length > 0 ? mentioned : categories.slice(0, 4);
    const lines = relevant.map((category) => {
      const items = products
        .filter((product) => product.categoryId === category.id)
        .slice(0, 3)
        .map((product) => `  · ${product.name} — ${formatMoney(product.priceCents)}`);
      return `• ${category.name}\n${items.join("\n")}`;
    });
    return {
      reply: [
        `El catálogo de ${business.shortName} está organizado así:`,
        "",
        ...lines,
        "",
        "Puedes preguntarme por un platillo o decirme qué quieres ordenar.",
      ].join("\n"),
      memory,
      createdOrder: null,
    };
  }

  // Flujo de pedido en curso (entrega, nombre, teléfono, dirección).
  const flowReply = orderFlowReply(input, memory, normalized);
  if (flowReply) return flowReply;

  // Nueva intención de pedido.
  const parsed = parseOrderItems(normalized, products);
  const hasQuantity = /\b(\d|un|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\b/.test(normalized);
  if (parsed.items.length > 0 && (isOrderIntent(normalized) || hasQuantity || memory.draft)) {
    const baseDraft: ChatDraft = memory.draft ?? { items: [] };
    const items = mergeDraftItems(baseDraft.items, parsed.items, products);
    const deliveryType: DeliveryType | undefined = /\bdomicilio|envio|reparto\b/.test(normalized)
      ? "domicilio"
      : /\b(recoger|para llevar|sucursal|local)\b/.test(normalized)
        ? "recoger"
        : baseDraft.deliveryType;
    const draft: ChatDraft = {
      ...baseDraft,
      items,
      ...(deliveryType ? { deliveryType } : {}),
    };
    const extras: string[] = [];
    if (parsed.unavailable.length > 0) {
      extras.push(
        `Por hoy no tengo disponible: ${parsed.unavailable.join(", ")}.`,
      );
    }
    if (parsed.adjusted.length > 0) {
      extras.push(
        `Ajusté la cantidad de ${parsed.adjusted.join(", ")} a la existencia disponible.`,
      );
    }
    const summary = replySummary(business, products, orders, draft);
    const nextStage = deliveryType ? "nombre" : "entrega";
    return {
      reply: [
        ...extras,
        ...(extras.length > 0 ? [""] : []),
        summary,
        "",
        deliveryType
          ? "¿A nombre de quién registro el pedido?"
          : "¿Lo quieres para recoger en sucursal o a domicilio?",
      ].join("\n"),
      memory: { stage: nextStage, draft, lastOrderNumber: memory.lastOrderNumber },
      createdOrder: null,
    };
  }

  if (isOrderIntent(normalized)) {
    const picks = featuredProducts(products);
    return {
      reply: [
        "Claro, puedo tomar tu pedido. Dime qué te gustaría y cuántas piezas.",
        "",
        ...picks.map(productLine),
        "",
        "Por ejemplo: “Quiero 2 margaritas y una limonada”.",
      ].join("\n"),
      memory,
      createdOrder: null,
    };
  }

  if (/\b(gracias|muchas gracias|excelente|perfecto)\b/.test(normalized)) {
    return {
      reply: `Con gusto. Soy el Concierge de ${business.shortName}; estoy aquí si necesitas algo más.`,
      memory,
      createdOrder: null,
    };
  }

  if (/\b(hola|buenas|buenos dias|buenas tardes|buenas noches)\b/.test(normalized)) {
    const picks = featuredProducts(products);
    const wait = estimateWait(business, orders);
    return {
      reply: [
        `Hola, soy el Concierge de ${business.shortName}.`,
        `${business.open ? "Estamos abiertos" : "Estamos cerrados"} y el tiempo estimado ahora es de ${wait.min}–${wait.max} min.`,
        "",
        "Puedo ayudarte con el menú, precios, ingredientes, el estado de un pedido o tomar uno nuevo.",
        "",
        "Algunos favoritos:",
        ...picks.map(productLine),
      ].join("\n"),
      memory,
      createdOrder: null,
    };
  }

  return {
    reply: [
      "Puedo ayudarte con el menú, precios, ingredientes, tiempos de entrega, el estado de tu pedido o tomar una orden nueva.",
      "",
      "Prueba con: “¿Qué me recomiendas?”, “¿Cuánto tarda el pedido?” o “Quiero 2 margaritas y una limonada”.",
    ].join("\n"),
    memory,
    createdOrder: null,
  };
}

function isOrderIntent(normalized: string): boolean {
  return /\b(quiero|quisiera|me das|me pones|ordena|ordenar|pedir|pide|agrega|anota|para llevar|a domicilio|domicilio|carrito|pedido)\b/.test(
    normalized,
  );
}

export function customerSuggestions(
  business: Business,
  products: Product[],
  memory: ChatMemory,
): string[] {
  if (memory.lastOrderNumber !== null) {
    return [
      `¿Cómo va mi pedido #${memory.lastOrderNumber}?`,
      "¿Cuánto tarda el pedido?",
      "¿Qué me recomiendas?",
      "Quiero pedir algo más",
    ];
  }

  switch (business.kind) {
    case "pizzeria":
      return [
        "¿Qué pizzas me recomiendas?",
        "¿Cuánto tarda el pedido?",
        "¿Tienen opciones vegetarianas?",
        "Quiero 2 margaritas y una limonada",
      ];
    case "taqueria":
      return [
        "¿Qué tacos me recomiendas?",
        "¿Tienen opciones vegetarianas?",
        "¿Cuánto tarda el pedido?",
        "Quiero 4 tacos al pastor y una horchata",
      ];
    case "cafeteria":
      return [
        "¿Qué café me recomiendas?",
        "¿Tienen panadería del día?",
        "¿Cuánto tarda el pedido?",
        "Quiero un flat white y un croissant",
      ];
    case "boutique":
      return [
        "¿Qué prendas son nuevas?",
        "¿Qué tallas tienen?",
        "¿Cuánto tarda la entrega?",
        "Quiero el Vestido Midi Nube",
      ];
  }

  const featuredName = featuredProducts(products)[0]?.name;
  return [
    "¿Qué me recomiendas?",
    "¿Cuánto tarda el pedido?",
    "¿Qué opciones tienen?",
    featuredName ? `Quiero ${featuredName}` : "Quiero hacer un pedido",
  ];
}

export interface StaffReplyInput {
  text: string;
  business: Business;
  products: Product[];
  categories: Category[];
  orders: Order[];
  staffName: string;
  canViewFinancials: boolean;
}

export function respondToStaff(input: StaffReplyInput): string {
  const normalized = normalize(input.text);
  const { business, products, categories, orders, canViewFinancials } = input;
  const metrics = getBusinessMetrics(business, products, orders, "hoy");
  const pending = orders.filter((order) => order.status === "pendiente");
  const lowStock = products.filter(
    (product) => product.available && product.trackStock && product.stock <= product.lowStockThreshold,
  );
  const kitchen = estimateWait(business, orders);

  if (/\b(pendiente|por aprobar|aprobar|nuevos|cola)\b/.test(normalized)) {
    if (pending.length === 0) {
      return "No hay pedidos por aprobar en este momento. La cola está al día.";
    }
    return [
      `Hay ${pending.length} pedido${pending.length === 1 ? "" : "s"} esperando aprobación:`,
      "",
      ...pending.slice(0, 6).map(
        (order) =>
          `• #${order.number} · ${order.customerName} · ${formatMoney(order.totalCents)} · ${DELIVERY_LABELS[order.deliveryType]}`,
      ),
      "",
      "Puedes revisarlos y aprobarlos desde Órdenes.",
    ].join("\n");
  }

  if (/\b(agotar|agotarse|agotado|agotados|stock bajo|inventario|existencias|reabastecer|poco)\b/.test(normalized)) {
    if (lowStock.length === 0) {
      return "No hay productos por debajo del umbral de existencias. Todo el catálogo está en buen nivel.";
    }
    return [
      "Estos productos necesitan reposición:",
      "",
      ...lowStock
        .slice(0, 8)
        .map(
          (product) =>
            `• ${product.name} — quedan ${product.stock} (alerta en ${product.lowStockThreshold})`,
        ),
      "",
      "Puedes ajustar existencias desde Inventario.",
    ].join("\n");
  }

  if (/\b(venta|ventas|ingresos|factur|ticket promedio|resumen|como va|numeros|números)\b/.test(normalized)) {
    if (!canViewFinancials) {
      return [
        `Resumen operativo de hoy para ${business.shortName}:`,
        `• Pedidos aprobados: ${metrics.paidOrders}`,
        `• Pedidos por aprobar: ${metrics.pendingCount}`,
        `• En preparación: ${metrics.preparingCount}`,
        `• Listos: ${metrics.readyCount}`,
        `• Piezas vendidas: ${metrics.itemsSold}`,
        "",
        `Cocina con ${kitchen.activeCount} pedido${kitchen.activeCount === 1 ? "" : "s"} activo${kitchen.activeCount === 1 ? "" : "s"} · espera estimada ${kitchen.min}–${kitchen.max} min.`,
        "Las cifras financieras están reservadas para propietario y encargado.",
      ].join("\n");
    }
    return [
      `Resumen de hoy para ${business.shortName}:`,
      `• Ingresos aprobados: ${formatMoney(metrics.revenueCents)}`,
      `• Pedidos aprobados: ${metrics.paidOrders}`,
      `• Ticket promedio: ${formatMoney(metrics.avgTicketCents)}`,
      `• Pedidos por aprobar: ${metrics.pendingCount}`,
      `• Piezas vendidas: ${metrics.itemsSold}`,
      "",
      `Cocina con ${kitchen.activeCount} pedido${kitchen.activeCount === 1 ? "" : "s"} activo${kitchen.activeCount === 1 ? "" : "s"} · espera estimada ${kitchen.min}–${kitchen.max} min.`,
    ].join("\n");
  }

  if (/\b(mas vendido|más vendido|vendido|vendidos|top|popular|producto estrella|que se vende)\b/.test(normalized)) {
    if (metrics.topProducts.length === 0) {
      return "Todavía no hay ventas aprobadas hoy. En cuanto apruebes pedidos, verás aquí los más vendidos.";
    }
    return [
      "Los más vendidos de hoy:",
      "",
      ...metrics.topProducts.map(
        (item, index) =>
          `${index + 1}. ${item.name} — ${item.quantity} pzas${
            canViewFinancials ? ` · ${formatMoney(item.revenueCents)}` : ""
          }`,
      ),
    ].join("\n");
  }

  if (/\b(cocina|tarda|tiempo|demora|espera|capacidad)\b/.test(normalized)) {
    return [
      `Cocina: ${kitchen.activeCount} pedido${kitchen.activeCount === 1 ? "" : "s"} activo${kitchen.activeCount === 1 ? "" : "s"}.`,
      `Espera estimada: ${kitchen.min}–${kitchen.max} min.`,
      `En preparación ahora: ${metrics.preparingCount} · Listos: ${metrics.readyCount}.`,
    ].join("\n");
  }

  if (/\b(estado|pedido|orden)\b/.test(normalized)) {
    const numberMatch = normalized.match(/#?\b(\d{3,5})\b/);
    if (numberMatch?.[1]) {
      const order = orders.find((item) => item.number === Number(numberMatch[1]));
      if (order) {
        return [
          `Pedido #${order.number} · ${ORDER_STATUS_LABELS[order.status]}`,
          `${order.customerName} · ${DELIVERY_LABELS[order.deliveryType]}`,
          ...order.items.map((item) => `• ${item.quantity} × ${item.name}`),
          `Total: ${formatMoney(order.totalCents)}`,
        ].join("\n");
      }
    }
    return "Dime el número de pedido y te comparto su estado, por ejemplo: “Pedido 1044”.";
  }

  if (/\b(categoria|categorias|catálogo|catalogo|productos|menu|menú)\b/.test(normalized)) {
    return [
      `${business.shortName} tiene ${products.length} productos en ${categories.length} categorías:`,
      "",
      ...categories.map((category) => {
        const count = products.filter((product) => product.categoryId === category.id).length;
        return `• ${category.name} — ${count} producto${count === 1 ? "" : "s"}`;
      }),
      "",
      "¿Quieres que revise existencias o ventas de alguna categoría?",
    ].join("\n");
  }

  if (/\b(hola|buenas|buenos dias|buenas tardes|buenas noches)\b/.test(normalized)) {
    return [
      `Hola, ${input.staffName}. Tengo el pulso de ${business.shortName}:`,
      `• ${metrics.pendingCount} por aprobar · ${metrics.preparingCount} en preparación · ${metrics.readyCount} listos`,
      ...(canViewFinancials
        ? [`• Ingresos aprobados hoy: ${formatMoney(metrics.revenueCents)}`]
        : [`• Piezas vendidas hoy: ${metrics.itemsSold}`]),
      `• ${lowStock.length} producto${lowStock.length === 1 ? "" : "s"} con existencia baja`,
      "",
      "¿Qué quieres revisar?",
    ].join("\n");
  }

  return [
    "Puedo ayudarte con la operación del día. Prueba con:",
    "• “¿Cuántos pedidos hay por aprobar?”",
    "• “¿Qué productos están por agotarse?”",
    "• “Resume las ventas de hoy”",
    "• “¿Cuál es el más vendido?”",
    "• “¿Cómo está la cocina?”",
  ].join("\n");
}
