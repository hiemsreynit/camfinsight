import { fill } from "@/lib/fill";

export { fill };

// ---- Page titles ---------------------------------------------------------------------
export const pageTitles = {
  advisor: "AI Advisor · CamFinSight",
} as const;

// ---- heading, badges, text, list ------------------------------------------------------
export const frame = {
  title: "AI Advisor",
  badgeAi: "AI",
  text: "Ask about your finances. Every answer shows where its numbers came from.",
  conversations: "Conversations",
  showList: "Show conversations",
  hideList: "Hide conversations",
  loadFailed: "We couldn't load your conversations.",
  tryAgain: "Try again",
} as const;

export const list = {
  newConversation: "New conversation",
  search: "Search conversations",
  groupToday: "Today",
  groupYesterday: "Yesterday",
  groupPrevious7: "Previous 7 days",
  groupEarlier: "Earlier",
  footer: "Conversations are private to you.",
  empty: "No conversations yet.",
  noMatch: "No conversations match your search.",
  rename: "Rename",
  delete: "Delete",
  actionsFor: "Actions for {title}",
  closeSheet: "Close",
} as const;

export const rename = {
  title: "Rename",
  field: "Title",
  save: "Save changes",
  cancel: "Cancel",
  close: "Close",
  blank: "Enter a title.",
  tooLong: "A title can be up to 100 characters.",
  failed: "We couldn't rename this conversation. Please try again.",
} as const;

export const remove = {
  title: "Delete this conversation?",
  subtitle: "AI Advisor conversation",
  text: "This conversation will be removed for good, with all its questions and answers. This can't be undone.",
  confirm: "Delete",
  cancel: "Cancel",
  close: "Close",
  failed: "We couldn't delete this conversation. Please try again.",
} as const;

export const notFound = {
  title: "This conversation is no longer available",
  link: "Back to AI Advisor",
} as const;

// ---- A new chat and the composer -------------------------------------------------------------------
export const newChat = {
  heading: "What would you like to know, {first_name}?",
  text: "Answers use your records up to today, {date}.",
} as const;

export const ownerStarters = [
  "How much profit did we make this month?",
  "Which branch earned the most in October?",
  "What caused my expenses to increase?",
] as const;

export const managerStarters = [
  "How much profit did my branch make this month?",
  "What were my branch's top expenses in October?",
  "What caused my expenses to increase?",
] as const;

export const composer = {
  placeholder: "Ask about your revenue, expenses, invoices or stock…",
  send: "Send",
  counter: "{count} / 1,000",
  limit: "You've reached the limit of 30 questions this hour. Try again later.",
} as const;

export const voice = {
  start: "Ask by voice",
  stop: "Stop recording",
  listening: "Listening… {time} of {max} · tap the square to stop",
  writing: "Writing down your question…",
  nothingHeard: "I didn't catch anything. Try again, a little closer to the microphone.",
  unclear: "I couldn't make out the words. Try again a little slower, or type it.",
  noKhmer: "Khmer voice isn't set up on this server yet. Ask in English, or type it.",
  tooLong: "Writing it down took too long. Try a shorter question.",
  failed: "Your question couldn't be written down. Try again, or type it.",
  micBlocked: "Allow the microphone in your browser to ask by voice.",
} as const;

// ---- The message list ---------------------------------------------------------------------------------
export const thread = {
  toLatest: "Scroll to latest",
} as const;

// ---- The working turn --------------------------------------------------------------------------------
export const working = {
  status: "Working…",
  visual: "Generating visual…",
  steps: ["Understood the question", "Reading your records", "Writing the answer"] as const,
  stop: "Stop",
} as const;

// ---- An answer ---------------------------------------------------------------------------------------------
export const answer = {
  assistant: "CamFinSight Advisor",
  badgeAi: "AI",
  allBranches: "All branches",
  usdTotals: "Amounts in USD",
  asOf: "As of {date}",
  against: "vs {against}",
  insight: "AI insight",
  copy: "Copy answer",
  copied: "Copied",
  references: "Referenced records",
  note51: "{branch_name} is deactivated and has no {month} records, so it is not included.",
  chartTypes: "Chart types can't be chosen yet.",
} as const;

export const editMessage = {
  label: "Edit question",
  copy: "Copy question",
  copied: "Copied",
  field: "Edit your question",
  save: "Send",
  cancel: "Cancel",
  note: "Editing replaces this answer and the messages after it.",
} as const;

export const comparison = {
  change: "Change",
  percentChange: "% change",
  total: "Total",
  income: "income",
  expense: "expense",
} as const;

export const charts = {
  donutTotal: "total",
  ofRevenue: "{percent} of revenue",
} as const;

export const tableLabels = {
  bill: "Bill",
  supplier: "Supplier",
  branch: "Branch",
  due: "Due",
  amount: "Amount",
} as const;

// ---- The cards -----------------------------------------------------------------------------------------------
export const cards = {
  notEnoughTitle: "I don't have enough data",
  available: "What is available",
  noData: "No data for this period",
  ownBranch: "You can only ask about your own branch.",
  nonFinancial: "I can only answer questions about your business data.",
  noChangeTitle: "I can't change your records",
  noChange: "I can read your data but not change it. Use the page for that.",
  error: "I couldn't finish this answer. Please try again.",
  tryAgain: "Try again",
  availableYes: "Available",
  availableNo: "Not available",
} as const;

// ---- The side panel -------------------------------------------------------------------------------------------
export const panel = {
  title: "Referenced records",
  used: "Used for “{question}” · {date}, {time}",
  preview: "Preview",
  close: "Close",
  open: "Open {record}",
  customer: "Customer",
  issued: "Issued",
  due: "Due",
  branch: "Branch",
  total: "Total",
  paid: "Paid",
  supplier: "Supplier",
  billDate: "Bill date",
  balanceDue: "Balance due",
  reference: "Reference",
  date: "Date",
  description: "Description",
  amount: "Amount",
  usdEquivalent: "USD equivalent",
} as const;
