import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  logging: {
    serverFunctions: false,
  },
  // The old invoice links land on Sales Management's pages, with the same id (SLM-R04, SLM-D03,
  // SLM-D38); not permanent, so a browser doesn't keep them if the routes move
  async redirects() {
    return [
      // Banking is one page with tabs; the old routes land on the right tab and keep their query
      { source: "/banking/accounts", destination: "/banking", permanent: false },
      { source: "/banking/uncategorised", destination: "/banking?tab=uncategorised", permanent: false },
      { source: "/banking/imports", destination: "/banking?tab=imports", permanent: false },
      // Monthly Reports is one page; the old All reports route lands on it
      { source: "/monthly-reports/all", destination: "/monthly-reports", permanent: false },
      // Sales and Financial Records have no Overview; they open on Invoices and Bills (Transactions is reached from the Dashboard)
      { source: "/sales", destination: "/sales/invoices", permanent: false },
      { source: "/financial-records", destination: "/financial-records/bills", permanent: false },
      { source: "/finance/invoices", destination: "/sales/invoices", permanent: false },
      { source: "/finance/invoices/:invoiceId", destination: "/sales/invoices/:invoiceId", permanent: false },
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
  // A receipt file is sent to a server action: 10 MB at most, and the multipart framing needs a little more than that
  experimental: {
    serverActions: { bodySizeLimit: "11mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
