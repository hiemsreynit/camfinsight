export type Illustration = {
  src: string;
  alt: string;
  width: number;
  height: number;
};

export type MutedText = { text: string; muted: string };

export type IconName =
  | "camera"
  | "layers"
  | "check"
  | "calendar"
  | "chart"
  | "sparkles"
  | "file";

export const siteName = "CamFinSight";

export const skipLink = "Skip to main content";

export const landmarks = { main: "Main", footer: "Footer" };

export const sectionIds = {
  top: "top",
  integrations: "integrations",
  features: "features",
  roles: "roles",
  onYourPhone: "on-your-phone",
  guides: "guides",
  getStarted: "get-started",
} as const;

export const nav = {
  homeLabel: "CamFinSight, home",
  links: [
    { label: "Home", href: "/#top" },
    { label: "Features", href: "/#features" },
    { label: "Roles", href: "/#roles" },
    { label: "Guides", href: "/#guides" },
  ],
  login: "Login",
  getStarted: "Get Started",
  openMenu: "Open menu",
  closeMenu: "Close menu",
  menuTitle: "Menu",
  themeToLight: "Switch to light theme",
  themeToDark: "Switch to dark theme",
};

export const hero = {
  badge: "New",
  badgeText: "AI financial advisor: ask your numbers in plain English",
  headline: {
    text: "Keep your books, know your cash, plan what comes next",
    muted: "plan what comes next",
  } satisfies MutedText,
  subhead:
    "CamFinSight helps small retail businesses in Cambodia keep their books, understand their cash and plan ahead, in USD or KHR.",
  primaryCta: "Get Started",
  secondaryCta: "See how it works",
  proof: {
    text: "Built for Cambodian retail shops and their branches",
    strong: "Built for Cambodian",
  },
  cards: {
    revenue: { label: "Monthly revenue", value: "$48.9K", change: "+12.5%" },
    runway: { label: "Cash runway", value: "74 days" },
    reconciliation: "Reconciliation signed off",
  },
  illustration: {
    src: "/landing/hero-phone.png",
    alt: "The CamFinSight dashboard on a phone: monthly revenue, Health Score and recent transactions",
    width: 984,
    height: 1530,
  } satisfies Illustration,
};

export const integrations = {
  title: "Works with the tools you already use",
  items: ["Shopify", "WeBill365", "Telegram"] as const,
};

export const features = {
  pill: "Features",
  heading: {
    text: "Your books, cash and plans, all in one place",
    muted: "all in one place",
  } satisfies MutedText,
  subhead:
    "From a receipt snapped at the counter to a revenue forecast, CamFinSight turns everyday shop records into a clear picture, no accounting skills needed.",
  items: [
    {
      number: "01",
      title: "Snap it, AI books it",
      body: "Receipts, bills, payment slips and bank statements go into one ledger with almost no typing. AI reads and checks each record, so you only fix what it flags.",
      points: [
        { icon: "camera", text: "Reads receipts, bills and payment slips from a photo" },
        { icon: "layers", text: "Imports your bank statement files" },
        { icon: "check", text: "Flags duplicates and unusual amounts before posting" },
      ],
      illustration: {
        src: "/landing/feature-receipt.png",
        alt: "A receipt read by AI, with date, amount, category and account filled in",
        width: 1040,
        height: 772,
      },
    },
    {
      number: "02",
      title: "Know your cash position",
      body: "Keep one ledger in USD and KHR across cash tills, bank accounts and mobile wallets, and check it against your bank statements.",
      points: [
        { icon: "calendar", text: "Every entry keeps its own currency and exchange rate" },
        { icon: "chart", text: "Bank reconciliation against your statements" },
        { icon: "check", text: "A Business Health Score on your dashboard" },
      ],
      illustration: {
        src: "/landing/feature-cash.png",
        alt: "Cash, bank and wallet balance with a chart against last year",
        width: 1040,
        height: 918,
      },
    },
    {
      number: "03",
      title: "Ask your numbers anything",
      body: "Understand your business without accounting skills. Ask a question in plain English and get a clear answer from your own records.",
      points: [
        { icon: "sparkles", text: "Answers come from your own records" },
        { icon: "file", text: "A monthly AI report on the 1st, exportable as PDF" },
        { icon: "chart", text: "Revenue forecasts up to 90 days ahead" },
      ],
      illustration: {
        src: "/landing/feature-advisor.png",
        alt: "An AI financial advisor answer explaining why expenses rose this month",
        width: 1040,
        height: 884,
      },
    },
  ] satisfies {
    number: string;
    title: string;
    body: string;
    points: { icon: IconName; text: string }[];
    illustration: Illustration;
  }[],
};

export const roles = {
  pill: "Roles",
  heading: {
    text: "One business, many branches. Everyone sees exactly their part, with every record kept separate per branch.",
    muted: "with every record kept separate per branch",
  } satisfies MutedText,
  manager: {
    title: "Branch Manager",
    figure: "1",
    figureLabel: "assigned branch",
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
    figureLabel: "branches",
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
  heading: {
    text: "Snap, ask and check, right from the shop floor",
    muted: "right from the shop floor",
  } satisfies MutedText,
  body: "CamFinSight works in your phone's browser, so there's nothing to install.",
  phones: {
    alt: "Three phone screens: a forecast, monthly revenue and the AI advisor",
    width: 1844,
    height: 1358,
    items: [
      { src: "/landing/phone-forecast.png", width: 700, height: 1192, x: 0, y: 120 },
      { src: "/landing/phone-home.png", width: 780, height: 1358, x: 532, y: 0, middle: true },
      { src: "/landing/phone-advisor.png", width: 700, height: 1192, x: 1144, y: 120 },
    ] as { src: string; width: number; height: number; x: number; y: number; middle?: boolean }[],
  },
};

export const guides = {
  pill: "Guides",
  heading: {
    text: "Guides, tips and ideas to run your shop with confidence",
    muted: "to run your shop with confidence",
  } satisfies MutedText,
  body: "Practical how-tos for owners and branch managers, from importing receipts to reading your Health Score.",
  cards: [
    {
      id: "guide-1",
      slug: "reading-your-health-score",
      thumbnail: { src: "/landing/guide-1.png", width: 724, height: 540 },
      topic: "Dashboard",
      readTime: "5 min read",
      title: "Reading Your Health Score",
      date: "October 12, 2025",
    },
    {
      id: "guide-2",
      slug: "from-receipts-to-ledger",
      thumbnail: { src: "/landing/guide-2.png", width: 724, height: 540 },
      topic: "Data import",
      readTime: "4 min read",
      title: "From Receipts to Ledger",
      date: "October 18, 2025",
    },
    {
      id: "guide-3",
      slug: "planning-for-a-cash-crunch",
      thumbnail: { src: "/landing/guide-3.png", width: 724, height: 540 },
      topic: "Forecasting",
      readTime: "6 min read",
      title: "Planning for a Cash Crunch",
      date: "October 24, 2025",
    },
  ],
};

export const cta = {
  heading: {
    text: "Know your numbers, plan your next move",
    muted: "plan your next move",
  } satisfies MutedText,
  body: "Set up your business in minutes, invite your branch managers, and see your books, cash and revenue forecast in one place.",
  button: "Get Started",
  chips: { telegram: "Telegram alert sent", invited: "Branch manager invited" },
  stats: [
    { value: 2, label: "Currencies, USD and KHR" },
    { value: 3, label: "Integrations: Shopify, WeBill365 and Telegram" },
    { value: 90, label: "Days of revenue forecast, at most" },
    { value: 2, label: "Roles: Business Owner and Branch Manager" },
  ],
};

export const footer = {
  tagline: "Bookkeeping, cash and planning for small retail businesses in Cambodia.",
  columns: [
    {
      title: "Product",
      links: [
        { label: "Dashboard", href: "/#features" },
        { label: "Data import", href: "/#features" },
        { label: "Forecasting", href: "/#features" },
      ],
    },
    {
      title: "Platform",
      links: [
        { label: "Web app", href: "/sign-in" },
        { label: "On your phone", href: "/#on-your-phone" },
        { label: "AI financial advisor", href: "/#features" },
        { label: "Monthly AI report", href: "/#features" },
      ],
    },
    {
      title: "Others",
      links: [
        { label: "Integrations", href: "/#integrations" },
        { label: "Guides", href: "/#guides" },
      ],
    },
  ],
  copyright: "© 2026 CamFinSight. All rights reserved.",
  backToTop: "Back to top",
  // The giant faint word across the bottom (decorative, hidden from screen readers)
  wordmark: "CamFinSight",
};

export const pageMetadata = {
  title: "CamFinSight",
  description: hero.subhead,
};
