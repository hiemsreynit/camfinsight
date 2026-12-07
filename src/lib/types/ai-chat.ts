/** `chat_messages.status` */
export type ChatStatus = "ANSWERED" | "INCONCLUSIVE" | "ERROR";


export type ChatSession = {
  session_id: string;
  title?: string | null;
  created_at: string;
  /** Time of the latest message */
  last_message_at?: string | null;
  user_id: string;
  business_id: string;
};

export type ChatMessage = {
  message_id: string;
  user_prompt: string;
  status: ChatStatus;
  model_response?: ModelResponse | null;
  created_at: string;
  session_id: string;
};

// ---- chat_messages.model_response -------------------------------------------------------------

export type AnswerFormat = "text" | "table" | "chart";

export type Highlight = {
  label: string;
  value: number;
  currency: "USD" | "KHR";
  /** A rise or fall on an earlier period, in percent, signed */
  change?: { percent: number; against: string } | null;
  rise_is_bad?: boolean;
};

export type ResultTable = {
  columns: string[];
  rows: (string | number | null)[][];
};

export type ChartSpec = {
  type: "bar" | "line" | "donut";
  /** The table column on the x axis */
  x: string;
  /** The table columns drawn */
  y: string[];
  title?: string;
};

export type AnswerNote = {
  kind: "info" | "insight";
  title: string | null;
  text: string;
};

export type ReferenceType = "report" | "invoice" | "bill" | "transaction" | "sale" | "financial_account";

export type Reference = {
  type: ReferenceType;
  label: string;
  record_id: string | null;
  amount?: { value: number; currency: "USD" | "KHR" } | null;
};

export type AvailableRow = { text: string; is_available: boolean };

export type ModelResponse = {
  answer: string;
  answer_format: AnswerFormat;
  period: { from: string; to: string } | null;
  highlights: Highlight[];
  table?: ResultTable | null;
  chart?: ChartSpec | null;
  sql: string;
  row_count: number;
  scope: { business_id: string; branch_id: string | null };
  notes: AnswerNote[];
  references: Reference[];
  available: AvailableRow[];
  follow_up_suggestions: string[];
  reason: string | null;
  error: { code: string; message: string } | null;
  exchange_rate: number;
  scope_label: string;
};
