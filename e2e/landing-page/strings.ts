// The landing page copy from spec §6, quoted literally on purpose: the tests don't
// import src/features/landing/content.ts, so they catch any drift from the spec.

export const sectionIds = [
  "top",
  "integrations",
  "features",
  "roles",
  "on-your-phone",
  "testimonials",
  "guides",
  "get-started",
] as const;

export const navLinks = [
  { name: "Home", href: "#top" }, // LND-M01
  { name: "Features", href: "#features" }, // LND-M02
  { name: "Roles", href: "#roles" }, // LND-M03
  { name: "Guides", href: "#guides" }, // LND-M79
];

export const m = {
  login: "Login", // LND-M04
  getStarted: "Get Started", // LND-M05, M14, M63
  openMenu: "Open menu", // LND-M06
  menuTitle: "Menu", // LND-M07
  skip: "Skip to main content", // LND-M08
  closeMenu: "Close menu", // LND-M77
  home: "CamFinSight, home", // LND-M76
  toDark: "Switch to dark theme", // LND-M81
  toLight: "Switch to light theme", // LND-M81
  heroAlt: "The CamFinSight dashboard on a phone: monthly revenue, Health Score and recent transactions", // LND-M20
  receiptAlt: "A receipt read by AI, with date, amount, category and account filled in", // LND-M29
  cashAlt: "Cash, bank and wallet balance of $48,500 with a chart against last year", // LND-M34
  advisorAlt: "An AI financial advisor answer explaining why expenses rose 12% this month", // LND-M39
  phonesAlt: "Three phone screens: a forecast, monthly revenue and the AI advisor", // LND-M60
};

export const hero = {
  badge: "New",
  badgeText: "AI financial advisor: ask your numbers in plain English",
  headline: "Keep your books, know your cash, plan what comes next",
  headlineMuted: "plan what comes next",
  subhead:
    "CamFinSight helps small retail businesses in Cambodia keep their books, understand their cash and plan ahead, in USD or KHR.",
  secondary: "See how it works",
  proof: "Built for Cambodian retail shops and their branches",
  proofStrong: "Built for Cambodian",
  cards: ["Monthly revenue", "$48.9K", "+12.5%", "Cash runway", "74 days", "Reconciliation signed off"],
};

export const integrations = { title: "Works with the tools you already use", names: ["Shopify", "WeBill365", "Telegram"] };

export const features = {
  pill: "Features",
  heading: "Your books, cash and plans, all in one place",
  headingMuted: "all in one place",
  subhead:
    "From a receipt snapped at the counter to a revenue forecast, CamFinSight turns everyday shop records into a clear picture, no accounting skills needed.",
  blocks: [
    {
      number: "01",
      title: "Snap it, AI books it",
      body: "Receipts, bills, payment slips and bank statements go into one ledger with almost no typing. AI reads and checks each record, so you only fix what it flags.",
      points: [
        "Reads receipts, bills and payment slips from a photo",
        "Imports your bank statement files",
        "Flags duplicates and unusual amounts before posting",
      ],
    },
    {
      number: "02",
      title: "Know your cash position",
      body: "Keep one ledger in USD and KHR across cash tills, bank accounts and mobile wallets, and check it against your bank statements.",
      points: [
        "Every entry keeps its own currency and exchange rate",
        "Bank reconciliation against your statements",
        "A Business Health Score on your dashboard",
      ],
    },
    {
      number: "03",
      title: "Ask your numbers anything",
      body: "Understand your business without accounting skills. Ask a question in plain English and get a clear answer from your own records.",
      points: [
        "Answers come from your own records",
        "A monthly AI report on the 1st, exportable as PDF",
        "Revenue forecasts up to 90 days ahead",
      ],
    },
  ],
};

export const roles = {
  pill: "Roles",
  heading:
    "One business, many branches. Everyone sees exactly their part, with every record kept separate per branch.",
  manager: {
    title: "Branch Manager",
    figure: "1",
    label: "assigned branch",
    body: "Runs day-to-day work for one branch and sees only that branch's records.",
    points: [
      "Record walk-in sales for the branch",
      "Record the branch's bills",
      "Prepare bank reconciliations for the branch's accounts",
      "View the branch's stock",
      "Joins by invitation from the owner",
    ],
  },
  owner: {
    title: "Business Owner",
    badge: "Full access",
    figure: "All",
    label: "branches",
    body: "Sets up the business, invites Branch Managers and sees every branch.",
    points: [
      "Manage branches, managers and business settings",
      "Manage the item catalog and categories",
      "Sign off every bank reconciliation",
      "Revenue forecasts and what-if scenarios",
      "Connect Shopify and WeBill365",
    ],
  },
};

export const onYourPhone = {
  pill: "On your phone",
  heading: "Snap, ask and check, right from the shop floor",
  body: "CamFinSight works in your phone's browser, so there's nothing to install.",
};

export const testimonial = {
  quotes: [
    {
      quote:
        "I snap the receipt and it's in the books. At the end of the month I finally know where the money went, in dollars and in riel.", // LND-M86
      name: "Vuththana", // LND-M87
      shop: "Owner, Sample Mart · Phnom Penh", // LND-M87
      initials: "VU", // LND-M87
    },
    {
      quote:
        "Closing the till used to take an hour of counting and guessing. Now I enter the count and see right away if we are over or short.",
      name: "Vechey",
      shop: "Branch Manager, Sample Mini Market",
      initials: "VE",
    },
    {
      quote:
        "The cash warning came three weeks early. We delayed one supplier order and never ran short. That alone was worth it.",
      name: "Sokry",
      shop: "Founder, Sample Shop · Siem Reap",
      initials: "SO",
    },
  ],
  label: "Customer feedback",
  previous: "Previous quote",
  next: "Next quote",
  show: ["Show quote 1", "Show quote 2", "Show quote 3"],
  pause: "Pause automatic quote changes",
  play: "Play automatic quote changes",
};

export const guides = {
  pill: "Guides",
  heading: "Guides, tips and ideas to run your shop with confidence",
  body: "Practical how-tos for owners and branch managers, from importing receipts to reading your Health Score.",
  // LND-M89, LND-M90, LND-M91: topic, read time, title, date
  cards: [
    ["Dashboard", "5 min read", "Reading Your Health Score", "October 12, 2025"],
    ["Data import", "4 min read", "From Receipts to Ledger", "October 18, 2025"],
    ["Forecasting", "6 min read", "Planning for a Cash Crunch", "October 24, 2025"],
  ],
};

export const cta = {
  heading: "Know your numbers, plan your next move",
  body: "Set up your business in minutes, invite your branch managers, and see your books, cash and revenue forecast in one place.",
  chips: ["Telegram alert sent", "Branch manager invited"],
  stats: [
    { value: "2", label: "Currencies, USD and KHR" },
    { value: "3", label: "Integrations: Shopify, WeBill365 and Telegram" },
    { value: "90", label: "Days of revenue forecast, at most" },
    { value: "2", label: "Roles: Business Owner and Branch Manager" },
  ],
};

export const footer = {
  tagline: "Bookkeeping, cash and planning for small retail businesses in Cambodia.",
  columns: [
    {
      title: "Product",
      links: [
        { name: "Dashboard", href: "#features" },
        { name: "Data import", href: "#features" },
        { name: "Forecasting", href: "#features" },
      ],
    },
    {
      title: "Platform",
      links: [
        { name: "Web app", href: "/sign-in" },
        { name: "On your phone", href: "#on-your-phone" },
        { name: "AI financial advisor", href: "#features" },
        { name: "Monthly AI report", href: "#features" },
      ],
    },
    {
      title: "Others",
      links: [
        { name: "Integrations", href: "#integrations" },
        { name: "Guides", href: "#guides" },
      ],
    },
  ],
  copyright: "© 2026 CamFinSight. All rights reserved.",
  backToTop: "Back to top",
  wordmark: "CamFinSight", // LND-M85
};

// Every string that may appear as text on the page (LND-R04)
export const allCopy: string[] = [
  "CamFinSight",
  ...navLinks.map((l) => l.name),
  m.login,
  m.getStarted,
  m.openMenu,
  m.menuTitle,
  m.skip,
  m.closeMenu,
  m.toDark,
  m.toLight,
  hero.badge,
  hero.badgeText,
  hero.headline,
  hero.subhead,
  hero.secondary,
  hero.proof,
  ...hero.cards,
  integrations.title,
  ...integrations.names,
  features.pill,
  features.heading,
  features.subhead,
  ...features.blocks.flatMap((b) => [b.number, b.title, b.body, ...b.points]),
  roles.pill,
  roles.heading,
  ...[roles.manager, roles.owner].flatMap((r) => [r.title, r.figure, r.label, r.body, ...r.points]),
  roles.owner.badge,
  onYourPhone.pill,
  onYourPhone.heading,
  onYourPhone.body,
  ...testimonial.quotes.flatMap((q) => [q.quote, q.name, q.shop, q.initials]),
  guides.pill,
  guides.heading,
  guides.body,
  ...guides.cards.flat(),
  cta.heading,
  cta.body,
  ...cta.chips,
  ...cta.stats.flatMap((s) => [s.value, s.label]),
  footer.tagline,
  ...footer.columns.flatMap((c) => [c.title, ...c.links.map((l) => l.name)]),
  footer.copyright,
  footer.backToTop,
];
