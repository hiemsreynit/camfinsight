import { fill } from "@/lib/fill";

export { fill };

export const pageTitle = "Bakong KHQR · CamFinSight";

export const labels = {
  bakong: "Bakong KHQR",
  webill365: "WeBill365",
  close: "Close",
  cancel: "Cancel",
} as const;

export const loadError = {
  text: "We couldn't load this page.",
  tryAgain: "Try again",
} as const;

// ---- Settings: the connection -----------------------------------------------------------------------------
export const intro = {
  text: "Get paid by KHQR straight to your Bakong account. Customers scan the code with their bank app, and we mark the invoice as paid.",
} as const;

export const notConnected = {
  title: "Connect Bakong KHQR",
  points: [
    "The code carries the exact balance of the invoice.",
    "The money goes straight to your Bakong account.",
    "A paid invoice is marked as paid for you.",
  ],
  note: "Have your Bakong account (name@bank) and the name customers should see ready.",
} as const;

export const statuses = {
  CONNECTED: "Connected",
  ERROR: "Needs attention",
  NOT_CONNECTED: "Not connected",
    DISCONNECTED: "Not connected",
} as const;

export const testMode = "Test mode";

export const connectDialog = {
  open: "Connect",
  edit: "Edit details",
  title: "Connect Bakong KHQR",
  editTitle: "Bakong details",
  accountUsername: "Bakong account",
  accountUsernamePlaceholder: "yourname@bank",
  accountUsernameHint: "Your Bakong ID, such as name@bank.",
  accountName: "Merchant name",
  accountNamePlaceholder: "Lucky Supermarket",
  accountNameHint: "Shown to the customer when they pay. 25 characters at most.",
  city: "City",
  cityPlaceholder: "Phnom Penh",
  cityHint: "Optional. Phnom Penh if left empty.",
  branch: "Branch",
  branchPlaceholder: "Choose a branch",
  optional: "Optional",
  submit: "Connect",
  save: "Save",
} as const;

export const fieldErrors = {
  accountUsername: "Enter your Bakong account, such as name@bank.",
  accountUsernameFormat: "Use the form name@bank, with no spaces.",
  accountUsernameLong: "The Bakong account is too long.",
  accountName: "Enter the merchant name.",
  accountNameLong: "The merchant name is 25 characters at most.",
  cityLong: "The city is 15 characters at most.",
  branch: "Choose an active branch.",
} as const;

export const card = {
  account: "Bakong account",
  merchant: "Merchant name",
  city: "City",
  branch: "Branch",
  confirmation: "Payment confirmation",
  confirmationAutomatic: "Automatic",
  confirmationUnavailable: "Not available right now",
  edit: "Edit details",
  disconnect: "Disconnect",
  testNote: "Test mode: no request is sent to Bakong, so a code is never really paid.",
} as const;

export const disconnectDialog = {
  title: "Disconnect Bakong KHQR?",
  text: "New invoices can't be paid by Bakong KHQR any more. Payments already made stay on their invoices.",
  cancel: "Cancel",
  confirm: "Disconnect",
} as const;

export const preference = {
  title: "Channel for invoices",
  text: "WeBill365 is connected too. Choose which one makes the QR when a customer pays an invoice.",
  bakong: "Bakong KHQR",
  bakongText: "Straight to your Bakong account",
  webill365: "WeBill365",
  webill365Text: "Through your WeBill365 bill",
  saved: "Preference saved.",
} as const;

// ---- Pay with KHQR: the invoice dialog ------------------------------------------------------------------------
export const pay = {
  button: "Pay with KHQR",
  title: "Pay with KHQR",
  descriptionPending: "Ask the customer to scan the code with their banking app.",
  amount: "Amount",
  merchant: "Pay to",
  expiresIn: "Expires in",
  expired: "Expired",
  qrAlt: "KHQR code to pay {amount}",
  qrAltAnyAmount: "KHQR code: scan it and enter the amount to pay",
  cardCaption: "Scan. Pay. Done.",
  downloadCard: "Download image",
  downloadFailed: "The image could not be saved. Try again.",
  creating: "Making the QR code…",
  waiting: "Waiting for payment…",
  waitingNote: "This page updates by itself as soon as the payment arrives.",
  unconfirmed: "We can't confirm the payment right now",
  unconfirmedNote: "If the customer has paid, it will show here once we can reach the bank. You can keep waiting.",
  paidTitle: "Payment received",
  paidNote: "The invoice has been updated.",
  paidAmount: "Amount paid",
  paidAt: "Paid",
  reference: "Bank reference",
  expiredTitle: "This QR code has expired",
  expiredNote: "Make a new one to take the payment.",
  failedTitle: "We found the payment but could not record it",
  failedNote: "The owner has been alerted. Please check the invoice before asking the customer to pay again.",
  cancelledTitle: "This payment was cancelled",
  cancelledNote: "No money will be taken with this code.",
  newCode: "Make a new QR code",
  cancel: "Cancel payment",
  cancelling: "Cancelling…",
  done: "Done",
  keepWaiting: "Keep waiting",
  useWebill: "Use WeBill365 instead",
  useWebillTitle: "Use WeBill365 instead?",
  useWebillText: "This Bakong QR code is cancelled first, so the customer can't pay twice. Then we make a WeBill365 code.",
  useWebillConfirm: "Cancel and use WeBill365",
  switching: "Switching…",
  channel: { BAKONG: "Bakong KHQR", WEBILL365: "WeBill365" },
  status: {
    PENDING: "Waiting for payment",
    UNCONFIRMED: "Can't confirm yet",
    PAID: "Paid",
    EXPIRED: "Expired",
    CANCELLED: "Cancelled",
    FAILED: "Needs attention",
  },
  statusAnnounce: {
    PAID: "Payment received.",
    EXPIRED: "The QR code expired.",
    CANCELLED: "The payment was cancelled.",
    UNCONFIRMED: "We can't confirm the payment right now.",
    PENDING: "Waiting for payment.",
    FAILED: "The payment was found but could not be recorded.",
  },
  noQr: "The QR code could not be shown. Make a new one.",
  tryAgain: "Try again",
} as const;

export const payErrors = {
  notConnectedOwner: "No KHQR channel is connected yet. Connect Bakong KHQR to take payments by QR.",
  notConnectedManager: "No KHQR channel is connected yet. Ask the business owner to connect Bakong KHQR.",
  connectLink: "Connect Bakong KHQR",
  notPayable: "This invoice can't be paid by QR any more. It may already be paid or cancelled.",
  forbidden: "You can't take payments for this invoice.",
  unreachable: "We couldn't reach the payment service. Try again in a moment.",
} as const;
