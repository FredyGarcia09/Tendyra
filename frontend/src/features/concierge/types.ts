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
  | { kind: "public"; slug: string; storeName?: string };

export function getScopeKey(scope: ConciergeScope): string {
  return scope.kind === "staff" ? "staff" : `public:${scope.slug}`;
}
