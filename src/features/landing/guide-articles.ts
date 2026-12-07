/** The guides of the landing page: what the cards open. Every claim is something the app does today. */
export type GuideSection = {
  heading: string;
  paragraphs?: string[];
  /** A list under the paragraphs: a step each (numbered) or a point each */
  items?: string[];
  numbered?: boolean;
};

export type GuideArticle = {
  slug: string;
  topic: string;
  readTime: string;
  title: string;
  date: string;
  intro: string;
  sections: GuideSection[];
  /** Where the guide ends: a line and the button it points to */
  closing: string;
};

export const guideArticles: GuideArticle[] = [
  {
    slug: "reading-your-health-score",
    topic: "Dashboard",
    readTime: "5 min read",
    title: "Reading Your Health Score",
    date: "October 12, 2025",
    intro:
      "The Health Score is one number from 0 to 100 at the top of your dashboard. It tells you in a glance how the business is doing, and which part to look at first when it isn't doing well.",
    sections: [
      {
        heading: "What goes into the score",
        paragraphs: ["The score is made of five parts. Each part earns points up to its weight, and the points add up to the score."],
        items: [
          "Profitability (25 points): your net margin. Zero points at 0% or less, full points at 20% or more.",
          "Cash runway (25 points): how many days your cash lasts at your current spending. Zero points at 7 days, full points at 90 days.",
          "Revenue trend (20 points): how sales moved against the period before. Zero points at a 20% fall, full points at a 10% rise.",
          "Overdue balances (15 points): the share of what customers owe that is overdue. Zero points at 50%, full points at 0%.",
          "Stock health (15 points): the share of your items with healthy stock. Zero points at 50%, full points at 100%.",
        ],
      },
      {
        heading: "What the number means",
        items: ["80 or more: Healthy", "60 to 79: Fair", "40 to 59: Needs attention", "Under 40: At risk"],
        paragraphs: ["Each part has its own bar, so a Fair score with a very low cash runway tells you where to act: cash, not sales."],
      },
      {
        heading: "When a part has no data",
        paragraphs: [
          "A part with nothing to measure yet, such as a new shop with no overdue invoices to judge, is left out. Its weight is shared among the other parts, so the score still adds up to 100.",
          "The score needs at least three parts with data. Before that, the dashboard says there is not enough data instead of showing a number that would be a guess.",
        ],
      },
      {
        heading: "Using it every week",
        items: [
          "Open the dashboard and read the score and its band.",
          "Find the part with the fewest points. That is the cheapest improvement.",
          "Act on that part: chase overdue invoices, restock the items that ran out, or review the costs that cut your margin.",
          "Check again next week and watch the number move.",
        ],
        numbered: true,
      },
    ],
    closing: "Your own score is waiting on your dashboard. Add your sales, bills and stock and it fills in.",
  },
  {
    slug: "from-receipts-to-ledger",
    topic: "Data import",
    readTime: "4 min read",
    title: "From Receipts to Ledger",
    date: "October 18, 2025",
    intro:
      "Every receipt and supplier bill you keep is money that should be in your books. CamFinSight reads the paper for you, you check it, and it lands in the ledger as one clean entry.",
    sections: [
      {
        heading: "Start with a photo",
        paragraphs: [
          "Open Financial Records and choose Upload receipt or Upload bill. Take a clear photo or a scan of one document, in JPG, PNG or WEBP up to 10 MB. Photograph one document at a time.",
        ],
      },
      {
        heading: "AI fills it in, you check it",
        paragraphs: [
          "AI reads the document and fills in the fields: the supplier, the date, the lines and the total. Nothing is saved until you have looked at it. Fix anything the AI got wrong, then confirm.",
          "You can also type a receipt or a bill in yourself when you have no photo.",
        ],
      },
      {
        heading: "One entry for each money movement",
        paragraphs: [
          "Confirming posts the entry to your ledger in the account you choose, with its category. A mistake is never erased: you add an opposite entry, so the history stays honest and the balances always add up.",
        ],
      },
      {
        heading: "Match it to the bank",
        items: [
          "Import your bank statement.",
          "Each line is suggested a receipt or category that fits, and you accept or reject the suggestion.",
          "Reconcile the account for the month: when the difference reaches zero, the month is ready to be signed off.",
        ],
        numbered: true,
      },
      {
        heading: "Sales that come in by themselves",
        paragraphs: [
          "Orders from a connected Shopify store and payments by KHQR through WeBill365 are recorded for you, so you only photograph what is on paper.",
        ],
      },
    ],
    closing: "Try it with the next receipt in your pocket. It takes a minute.",
  },
  {
    slug: "planning-for-a-cash-crunch",
    topic: "Forecasting",
    readTime: "6 min read",
    title: "Planning for a Cash Crunch",
    date: "October 24, 2025",
    intro:
      "Most shops don't fail from a lack of sales. They run out of cash on a day nobody was watching. Forecasting shows you that day early, while you can still do something about it.",
    sections: [
      {
        heading: "What the forecast starts from",
        paragraphs: [
          "The forecast begins with the cash in every account today, your recent costs, and an AI forecast of your revenue. It needs at least 14 days of recorded sales: before that, any prediction would be a guess, and the page tells you how many days you have so far.",
        ],
      },
      {
        heading: "Three lines, not one",
        paragraphs: [
          "You see a conservative, an expected and an optimistic result, so you see the risk as well as the plan. If the conservative line dips below zero, that is the warning to act on.",
        ],
      },
      {
        heading: "Watch for the cash warning",
        paragraphs: ["The forecast marks the day your cash would run low, before it happens, so a thin month is something you plan for and not something you find out."],
      },
      {
        heading: "Try a change before you make it",
        paragraphs: ["Plan a change lets you test a decision on top of the forecast without touching your records. Nothing is saved to your books and no alerts are sent."],
        items: [
          "Open a new branch: setup cost, monthly costs and expected sales.",
          "A supplier price rise: a percentage rise in the cost of goods.",
          "A sales drop: for all branches or for one branch.",
        ],
      },
      {
        heading: "A simple routine",
        items: [
          "Open Forecasting once a week, on the same day.",
          "Look at the conservative line. Note the lowest day.",
          "If it comes close to zero, run a scenario: what if a supplier raises prices, or sales drop?",
          "Decide early: chase overdue invoices, delay a purchase, or agree longer terms with a supplier.",
        ],
        numbered: true,
      },
      {
        heading: "Who can see it",
        paragraphs: ["Forecasts and what-if scenarios are for the Business Owner. Branch Managers see the recorded results for their own branch on the dashboard and in the monthly report."],
      },
    ],
    closing: "Your forecast builds itself from your records. Start recording and it will tell you what is coming.",
  },
];

export const guideBySlug = (slug: string) => guideArticles.find((guide) => guide.slug === slug);

export const articleText = {
  back: "All guides",
  startFree: "Create your account",
  signIn: "Sign in",
  next: "Read next",
  by: "CamFinSight",
};
