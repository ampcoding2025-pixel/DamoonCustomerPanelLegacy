/** Serialized Bale message shown in the developer messenger UI. */
export interface BaleMessageView {
  id: string;
  direction: "in" | "out";
  chatId: string;
  chatTitle: string;
  senderName: string;
  senderPhone: string;
  senderLabel: string;
  text: string;
  status: string;
  error: string;
  createdAt: Date;
}

/** Filters for listing Bale messages. */
export interface BaleMessageQuery {
  direction?: "" | "in" | "out";
  status?: "" | "sent" | "failed" | "received";
  chatId?: string;
  q?: string;
  hideCommands?: boolean;
  page?: number;
  limit?: number;
}

/** Paginated Bale message history. */
export interface BaleMessagesPage {
  messages: BaleMessageView[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
}

/** Bale webhook registration status for the settings UI. */
export interface BaleWebhookStatus {
  active: boolean;
  url: string;
  localUrl: string;
  pendingUpdates: number;
  lastError: string;
  publicUrlRequired: boolean;
}
