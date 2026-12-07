import { fill } from "@/lib/fill";

export { fill };

export const pageTitle = "WeBill365 · CamFinSight";

export const labels = {
  webill365: "WeBill365",
  close: "Close",
  cancel: "Cancel",
} as const;


export const loadError = {
  text: "We couldn't load this page.",
  tryAgain: "Try again",
} as const;

export const intro = {
  text: "Get paid by KHQR. Customers pay your invoices with their bank app, and we mark them as paid.",
} as const;

export const notConnected = {
  title: "Connect WeBill365",
  points: [
    "Every invoice you send gets a KHQR bill.",
    "Payments are found and recorded on the invoice for you.",
    "A bill can take any amount, so customers can pay in parts.",
  ],
  note: "Have your WeBill365 Account ID, secret key and account number ready. Don't have them? Ask WeBill365 support for API access.",
} as const;

export const connectDialog = {
  open: "Connect",
  title: "Connect WeBill365",
  accountId: "Account ID",
  accountIdPlaceholder: "Your WeBill365 Account ID",
  secretKey: "Secret key",
  secretKeyPlaceholder: "Your WeBill365 secret key",
  branch: "Branch",
  branchPlaceholder: "Choose a branch",
  currency: "Currency of your WeBill365 account",
  usdName: "USD",
  khrName: "KHR",
  accountNumber: "Account number",
  accountNumberPlaceholder: "Your WeBill365 account number",
  submit: "Connect",
  help: "Don't have an Account ID or secret key? Ask WeBill365 support for API access.",
} as const;

export const fieldErrors = {
  accountId: "Enter your Account ID.",
  secretKey: "Enter your secret key.",
  accountIdLong: "The Account ID is too long.",
  bankAccountLong: "The bank account number is too long.",
  accountNumber: "Enter your account number.",
  branch: "Choose an active branch.",
} as const;

export const connectErrors = {
  clientIdTaken: "This client ID is already connected.",
  alreadyConnected: "WeBill365 is already connected with another account. Disconnect it first.",
} as const;

// ---- The connection card ------------------------------------------------------------------------------------
export const card = {
  accountId: "Account ID",
  secretKey: "Secret key",
  replaceSecret: "Replace secret key",
  branch: "Branch",
  usd: "USD bank account",
  khr: "KHR bank account",
  disconnect: "Disconnect",
} as const;

export const statuses = {
  CONNECTED: "Connected",
  ERROR: "Problem",
  DISCONNECTED: "Disconnected",
} as const;

export const replaceDialog = {
  title: "Replace secret key",
  secretKey: "Secret key",
  submit: "Replace secret key",
} as const;

export const refused = "Saved, but WeBill365 refused the connection: {reason}";

export const disconnectDialog = {
  title: "Disconnect WeBill365?",
  text: "New invoices won't get a KHQR. Bills already issued can still be paid.",
  cancel: "Cancel",
  confirm: "Disconnect",
} as const;

export const attention = {
  heading: "Needs attention",
  time: "Time",
  amount: "Amount",
  problem: "Problem",
  problemText: "A payment couldn't be matched to an invoice.",
  tryAgain: "Try again",
  actions: "Actions",
  processed: "Payment matched.",
  notNeeded: "This payment update doesn't need another try.",
} as const;

export const panel = {
  title: "Pay by KHQR",
  khqrAlt: "Pay by KHQR",
  openInBank: "Open in bank app",
  onInvoice: "The KHQR is printed on the invoice. Customers scan it there.",
  bill: "Bill {bill_no}",
  retry: "Retry bill",
  /** Shown while the QR is being made for an invoice that has none yet: nobody has to ask for it */
  preparing: "Preparing the payment QR…",
  noKhqr: "This invoice has no KHQR yet.",
  paid: "This invoice is paid.",
  billCreated: "Bill created.",
  billFailed: "A bill couldn't be created for invoice {invoice_number}.",
} as const;
