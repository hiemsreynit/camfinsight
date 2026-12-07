import { fill } from "@/lib/fill";

export { fill };

// ---- Page titles ---------------------------------------------------------------------
export const pageTitles = {
  integrations: "Integrations · CamFinSight",
  shopify: "Shopify · CamFinSight",
} as const;

export const labels = {
  integrations: "Integrations",
  shopify: "Shopify",
  webill365: "WeBill365",
  bakong: "Bakong KHQR",
  close: "Close",
  cancel: "Cancel",
  actions: "Actions",
} as const;

export const tabs = {
  stores: "Stores",
  needsAttention: "Needs attention",
} as const;

export const picker = {
  store: "Store",
} as const;

/** The state of a provider on the Integrations list */
export const providerStatus = {
  NONE: "Not connected",
  CONNECTED: "Connected",
  SYNCING: "Updating",
  ERROR: "Problem",
  DISCONNECTED: "Not connected",
  moreStores: "{domain} and {count} more",
} as const;

export const badges = {
  CONNECTED: "Connected",
  SYNCING: "Updating",
  ERROR: "Problem",
  DISCONNECTED: "Disconnected",
} as const;

// ---- The cards --------------------------------------------------------------------------
export const card = {
  shopDomain: "Store address",
  branch: "Branch",
  synced: "Updated {time}",
  disconnected: "Disconnected. Sales already imported are kept.",
  needsAttention: "{count} orders need attention",
  retry: "Try again",
  /** The same call as Try again, offered on a store that works: read Shopify now instead of at the next quarter hour */
  syncNow: "Sync now",
  connect: "Connect",
  disconnect: "Disconnect",
} as const;

/** What the card adds for each `inventory_import_status`: none for a null status and none on a DISCONNECTED store. FIRST_RUNNING and RUNNING say the same. */
export const importCountWords = {
  products: ["product", "products"],
  were: ["was", "were"],
} as const;

export const importNotes = {
  NOT_IMPORTED: "Your products haven't been added from Shopify yet. Orders for products that aren't in Items wait under Needs attention.",
  /** `{created}`, `{created_without_sku}`, `{existing}` and `{failed}` are the whole numbers of `inventory_import_counts` */
  DONE: "{created} {products} added from Shopify, {created_without_sku} of them without a SKU. {existing} {were} already in Items and {failed} couldn't be added.",
  DONE_WITHOUT_CLAUSE: "{created} {products} added from Shopify. {existing} {were} already in Items and {failed} couldn't be added.",
  FAILED: "We couldn't finish adding your products from Shopify. Your orders still come in. Choose Add products from Shopify to try again.",
  FIRST_RUNNING: "Adding your products from Shopify…",
  RUNNING: "Adding your products from Shopify…",
} as const;

export const customerCountWords = {
  customers: ["customer", "customers"],
  were: ["was", "were"],
} as const;

export const customerImportNotes = {
  DONE: "{created} {customers} added from Shopify. {existing} {were} already in Customers and {failed} couldn't be added.",
  FAILED: "We couldn't finish adding your customers from Shopify. Your orders still come in. Choose Add customers from Shopify to try again.",
  RUNNING: "Adding your customers from Shopify…",
} as const;

export const customerImportAction = {
  button: "Add customers from Shopify",
} as const;

export const importAction = {
  button: "Add products from Shopify",
  /** The location dialog's title and its confirm button take the button's own words; the spec holds no other */
  locationField: "Shopify location",
  locationRequired: "Choose a location from this store.",
  reconnectRequired: "Disconnect this store and connect it again to add its products.",
} as const;

export const storeCount = {
  many: "{count} stores connected",
  one: "1 store connected",
} as const;

export const noStores = {
  text: "No Shopify store connected. Connect one to turn online orders into sales automatically.",
} as const;

export const notConnected = {
  title: "Connect your Shopify store",
  text: "Turn online orders into sales automatically.",
  points: [
    "Past orders, up to 90 days, are added as sales.",
    "Your active products are added to Items, with their stock.",
    "Your customers are added to Customers, with their contact details.",
  ],
  note: "Past orders don't change stock. If you already entered them by hand, they'll be counted twice.",
} as const;

export const relativeTimes = {
  justNow: "just now",
  minutes: "{count} min ago",
  hours: "{count} h ago",
  days: "{count} d ago",
} as const;

export const disconnectDialog = {
  title: "Disconnect Shopify?",
  text: "This store will stop talking to CamFinSight.",
  stops: ["New orders stop coming in.", "Stock changes here are no longer sent to the store."],
  kept: "Sales, items and customers already imported are kept.",
  again: "You can connect the store again at any time.",
  cancel: "Cancel",
  confirm: "Disconnect",
} as const;

export const connectForm = {
  heading: "Connect a store",
  note: "Past orders, up to 90 days, are added as sales without changing stock. If you already entered them by hand, they'll be counted twice.",
  shopDomain: "Store address",
  shopDomainPlaceholder: "my-store.myshopify.com",
  branch: "Branch",
  branchPlaceholder: "Choose a branch",
  customerNote: "Your Shopify customers are added to Customers, with their names, emails, phone numbers and addresses.",
  connect: "Connect",
  importNote: "Your active Shopify products are added to Items, with their stock. Gift cards aren't.",
} as const;

export const fieldErrors = {
  shopDomain: "Enter your store's address, like my-store.myshopify.com.",
  branch: "Choose an active branch.",
} as const;

export const connectNotices = {
  alreadyConnected: "This branch already has a store connected. Disconnect it first.",
  currencyNotAllowed: "This store sells in {currency}. Only USD and KHR stores can be connected.",
  notConfirmed: "We couldn't confirm the connection with Shopify. Try connecting again.",
  otherBusiness: "This store is already connected to another business.",
  otherBranch: "This store is already connected to another branch. Disconnect it there first.",
} as const;

// ---- Needs attention --------------------------------------------------------------------
export const columns = {
  order: "Order",
  date: "Date",
  total: "Total",
  problem: "Problem",
} as const;

/** The order cell: Shopify's order number with its `#` (the dictionary's `order_number` has none) */
export const orderNumber = "#{order_number}";

export const recordActions = {
  link: "Link or create item",
  retry: "Try again",
  reject: "Reject",
  handle: "Mark handled",
} as const;

export const emptyList = {
  text: "Nothing needs attention.",
  showing: "Showing {from}–{to} of {total} orders",
} as const;

export const problems = {
  UNMATCHED_SKU: "An item doesn't match: {line_list}. Link it to an item, or fix the SKU and try again.",
  UNSUPPORTED_CURRENCY: "This order is in {currency}. Only USD and KHR can be recorded.",
  SALE_FAILED: "The sale couldn't be created: {problem_detail}",
  PARTIAL_REFUND: "Partial refund of {amount}. Adjust this sale by hand if needed.",
  ORDER_NOT_FOUND: "A refund arrived for an order that isn't imported.",
  TOTAL_MISMATCH: "The order total on Shopify doesn't match the sale ({shopify_total} vs {sale_total}).",
} as const;

export const lineSuffixes = {
  noSku: " (no SKU)",
  giftCard: " (gift card)",
} as const;

export const lineList = {
  more: "{lines} and {count} more",
} as const;

export const rejectDialog = {
  title: "Reject this order?",
  text: "It won't become a sale, and this can't be undone.",
  cancel: "Cancel",
  confirm: "Reject",
} as const;

export const linkDialog = {
  title: "Link to item",
  item: "Item",
  createItem: "Create new item",
  /** Under a product no item matches: opens the item form filled with the product */
  createFromProduct: "Create item from this product",
  /** Under the lines, when a chosen item has a SKU and its Shopify product has none */
  writeSku: "Also add the item's SKU to the Shopify product, so the next orders match by SKU",
  confirm: "Link and try again",
  cancel: "Cancel",
  /** What the picker says before a choice */
  placeholder: "Choose an item",
  /** A line's facts, under its title */
  sku: "SKU",
  quantity: "Quantity",
  price: "Price",
  notAvailable: "Choose an active item.",
} as const;

export const createItemForm = {
  heading: "Create new item",
  name: "Name",
  sku: "SKU",
  skuHint: "Optional",
  sellingPrice: "Selling price (USD)",
  category: "Category",
  unit: "Unit",
  costPrice: "Cost price",
  placeholderCategory: "Choose a category",
  placeholderUnit: "Choose a unit",
  save: "Add item",
  back: "Cancel",
  skuTaken: "SKU already exists",
} as const;

export const tryAll = {
  notice: "{count} other orders wait for the same reason.",
  noticeOne: "1 other order waits for the same reason.",
  button: "Try them all",
  /** The always-there bar of the Needs attention tab */
  always: "Try every order that is waiting for an item again. The ones that now match are recorded as sales; the rest stay here.",
  buttonAll: "Try all again",
  /** `{recorded}` and `{need}` take one of the pair for a count of 1, or the other: [for 1, for any other count] */
  toast: "{posted} {recorded}, {waiting} {need}.",
  recorded: ["recorded as a sale", "recorded as sales"],
  need: ["still needs attention", "still need attention"],
} as const;

export const toasts = {
  retried: { title: "Order recorded as a sale." },
  linkedNoStock: { title: "Order recorded as a sale. No stock moved, because it was placed before your products were added." },
  handled: { title: "Marked as handled." },
  skuWritten: { title: "SKU added to the Shopify product." },
  skuAlreadySet: { title: "The Shopify product already has a SKU, so it was left as it is." },
  skuScope: { title: "The order is linked, but your Shopify store has not approved changing products. Connect the store again to approve it." },
  skuFailed: { title: "The order is linked, but the SKU could not be added in Shopify. Add it there yourself." },
} as const;

export const loadError = {
  text: "We couldn't load this page.",
  tryAgain: "Try again",
} as const;

/** "Publish to Shopify" on an item */
export const publishText = {
  menu: "Publish to Shopify",
  noStore: "Connect a Shopify store first (Settings → Integrations).",
  noSku: "Give the item a SKU first: Shopify matches orders to items by SKU.",
  created: "Added to your Shopify store. It has no stock there yet.",
  existing: "Your Shopify store already has this SKU, so nothing was added.",
} as const;
