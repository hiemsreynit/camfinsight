/** Lower case, accents and punctuation removed: "Sokha Coffee-House" → "sokha coffee house" */
const plain = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const pairs = (text: string) => {
  const joined = text.replace(/ /g, "");
  const list: string[] = [];
  for (let i = 0; i < joined.length - 1; i += 1) list.push(joined.slice(i, i + 2));
  return list;
};

/** 0–1: how alike two names are (Dice coefficient on letter pairs); "Sokka Coffee House" vs "Sokha Coffee House" ≈ 0.9 */
export function likeness(a: string, b: string): number {
  const left = pairs(plain(a));
  const right = pairs(plain(b));
  if (left.length === 0 || right.length === 0) return 0;
  const pool = [...right];
  let shared = 0;
  for (const pair of left) {
    const at = pool.indexOf(pair);
    if (at >= 0) {
      shared += 1;
      pool.splice(at, 1);
    }
  }
  return (2 * shared) / (left.length + right.length);
}

/**
 * The record a spoken name most likely means: one whose name contains every spoken word ("iced coffee" →
 * "Iced Coffee Bottle 250ml") comes first, then the most alike name, if alike enough. Undefined when nothing fits.
 */
export function bestMatch<T>(spoken: string | null | undefined, records: T[], nameOf: (record: T) => string, least = 0.6): T | undefined {
  const words = plain(spoken ?? "").split(" ").filter(Boolean);
  if (words.length === 0) return undefined;
  const containing = records.filter((record) => {
    const name = ` ${plain(nameOf(record))} `;
    return words.every((word) => name.includes(` ${word}`));
  });
  if (containing.length > 0) return containing.sort((a, b) => nameOf(a).length - nameOf(b).length)[0];
  let best: T | undefined;
  let score = least;
  for (const record of records) {
    const value = likeness(spoken ?? "", nameOf(record));
    if (value >= score) {
      best = record;
      score = value;
    }
  }
  return best;
}
