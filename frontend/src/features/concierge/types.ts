export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  createdAt: string;
}

export interface AiChatRequest {
  message: string;
  conversation_id?: string;
}

export interface AiChatResponse {
  conversation_id: string;
  reply: string;
}

export type ConciergeScope =
  | { kind: "staff" }
  | { kind: "public"; slug: string; storeName?: string; businessType?: string };

export interface ReportsSummaryTopProduct {
  product_id?: string;
  name: string;
  qty_sold?: number;
  quantity?: number;
  revenue_cents?: number;
}

export interface ReportsSummary {
  orders_count?: number;
  revenue_cents?: number;
  avg_ticket_cents?: number;
  items_sold?: number;
  counts?: {
    pending?: number;
    confirmed?: number;
    preparing?: number;
    ready?: number;
    completed?: number;
    cancelled?: number;
    [key: string]: number | undefined;
  };
  low_stock_count?: number;
  out_of_stock_count?: number;
  estimated_wait_minutes?: number;
  top_products?: ReportsSummaryTopProduct[];
}

export function getScopeKey(scope: ConciergeScope): string {
  return scope.kind === "staff" ? "staff" : `public:${scope.slug}`;
}
