import "server-only";

import { startJob } from "../../core/jobs";
import { invalid } from "../../core/http";
import type { Router } from "../../core/router";
import type { DemoDb } from "../../core/store";
import { dateAgo, round2 } from "../../core/util";
import type { DemoItem } from "../../seed/core";

/** Voice to invoice: a canned transcript built from real customers and items, and a draft read back from the text. */

const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, fifty: 50 };

/** The words a speaker would use for an item: its name without the pack size ("Drinking water 1.5L" → "drinking water") */
const spokenName = (item: DemoItem) =>
  item.item_name
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .replace(/\b\d+(\.\d+)?\s*(ml|l|g|kg)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();

function transcript(db: DemoDb, seed: number): string {
  const customers = db.core.customers.filter((c) => c.is_active && !c.anonymized_at);
  const items = db.core.items.filter((i) => i.is_active);
  const customer = customers[seed % customers.length];
  const a = items[(seed * 3) % items.length];
  const b = items[(seed * 7 + 5) % items.length];
  const c = items[(seed * 11 + 2) % items.length];
  const picks = [...new Map([a, b, c].map((i) => [i.item_id, i])).values()];
  const quantities = [24, 12, 6];
  const parts = picks.map((item, i) => `${quantities[i]} ${item.item_name}`);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
  return `Invoice for ${customer.customer_name}: ${list}. Due in two weeks.`;
}

function draft(db: DemoDb, text: string) {
  const lower = text.toLowerCase();
  const items = db.core.items.filter((i) => i.is_active);
  const customers = db.core.customers.filter((c) => !c.anonymized_at);

  const customer = customers.find((c) => lower.includes(c.customer_name.toLowerCase()));
  const forMatch = /\b(?:for|to|bill)\s+([^:,.]+)/i.exec(text);
  const spoken = customer?.customer_name ?? forMatch?.[1]?.trim() ?? null;

  const found: { item: DemoItem; at: number; name: string }[] = [];
  for (const item of items) {
    const full = item.item_name.toLowerCase();
    const short = spokenName(item);
    const at = lower.indexOf(full) >= 0 ? lower.indexOf(full) : short.length > 3 ? lower.indexOf(short) : -1;
    if (at >= 0) found.push({ item, at, name: lower.indexOf(full) >= 0 ? item.item_name : short });
  }
  // A shorter name inside a longer match ("drinking water" in "drinking water 1.5l") is the same mention
  const mentions = found
    .sort((x, y) => x.at - y.at || y.name.length - x.name.length)
    .filter((m, i, all) => !all.slice(0, i).some((o) => m.at >= o.at && m.at < o.at + o.name.length));

  const lines = mentions.map((m) => {
    const before = lower.slice(Math.max(0, m.at - 24), m.at);
    const num = /(\d+(?:\.\d+)?)\s*(?:[a-z]+\s+(?:of\s+)?)?$/.exec(before)?.[1];
    const word = /\b([a-z]+)\s*(?:[a-z]+\s+(?:of\s+)?)?$/.exec(before)?.[1];
    const quantity = num ? Number(num) : word && NUMBER_WORDS[word] ? NUMBER_WORDS[word] : 1;
    return { description: m.item.item_name, quantity: String(quantity), unit_price: m.item.selling_price.toFixed(2), item_id: m.item.item_id };
  });

  const days = /two weeks|14 days/.test(lower) ? 14 : /one week|a week|7 days/.test(lower) ? 7 : /30 days|a month|one month/.test(lower) ? 30 : null;
  const total = round2(lines.reduce((s, l) => s + Number(l.quantity) * Number(l.unit_price), 0));
  const currency = /riel|khr/.test(lower) ? "KHR" : "USD";
  const missing = [...(spoken ? [] : ["customer"]), ...(days ? [] : ["due_date"]), ...(lines.length ? [] : ["invoice_items"])];
  return {
    invoice: {
      invoice_date: dateAgo(0),
      due_date: days ? dateAgo(-days) : null,
      currency,
      discount_amount: "0.00",
      total_amount: currency === "USD" ? total.toFixed(2) : null,
      notes: null,
    },
    invoice_items: currency === "USD" ? lines : lines.map((l) => ({ ...l, unit_price: null })),
    review: {
      transcript: text,
      spoken_customer_name: spoken,
      missing_fields: missing,
      ambiguous_fields: currency === "KHR" ? ["unit_price"] : [],
    },
  };
}

export function registerVoice(r: Router) {
  r.post("/ai/voice/transcribe", ({ db, form }) => {
    const file = form?.get("file");
    if (!file || typeof file === "string") throw invalid("Attach a voice note.", { file: "Attach a recording." });
    const language = form?.get("language") === "km" ? "km" : "en";
    const seed = Math.floor(file.size / 997) + new Date().getUTCMinutes();
    return startJob(db, "voice-transcribe", { text: transcript(db, seed), language, language_uncertain: false });
  });

  r.post("/ai/voice/invoice-draft", ({ db, body }) => {
    const text = String(body?.text ?? "").trim();
    if (!text) throw invalid("There is no text to draft from.", { text: "Enter the transcript." });
    if (text.length > 2000) throw invalid("The transcript is too long.", { text: "Use 2000 characters or fewer." });
    return startJob(db, "voice-invoice-draft", draft(db, text));
  });
}
