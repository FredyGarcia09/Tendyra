import { create } from "zustand";
import { getScopeKey, type ChatMessage, type ConciergeScope } from "./types";

interface ConciergeSession {
  conversationId: string | null;
  messages: ChatMessage[];
}

interface ConciergeStoreState {
  sessions: Record<string, ConciergeSession>;
  appendExchange: (
    scope: ConciergeScope,
    userMessage: ChatMessage,
    assistantMessage: ChatMessage,
    conversationId: string,
  ) => void;
  resetSession: (scope: ConciergeScope) => void;
}

const EMPTY_SESSION: ConciergeSession = {
  conversationId: null,
  messages: [],
};

export const useConciergeStore = create<ConciergeStoreState>((set) => ({
  sessions: {},
  appendExchange: (scope, userMessage, assistantMessage, conversationId) => {
    const key = getScopeKey(scope);
    set((state) => {
      const current = state.sessions[key] ?? EMPTY_SESSION;
      return {
        sessions: {
          ...state.sessions,
          [key]: {
            conversationId,
            messages: [...current.messages, userMessage, assistantMessage],
          },
        },
      };
    });
  },
  resetSession: (scope) => {
    const key = getScopeKey(scope);
    set((state) => ({
      sessions: {
        ...state.sessions,
        [key]: { conversationId: null, messages: [] },
      },
    }));
  },
}));

export function selectConciergeSession(
  sessions: Record<string, ConciergeSession>,
  scope: ConciergeScope,
): ConciergeSession {
  return sessions[getScopeKey(scope)] ?? EMPTY_SESSION;
}
