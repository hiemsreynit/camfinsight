const quote = (value: string | number | null | undefined) => {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** The CSV text of a header and rows */
export const toCsv = (header: string[], rows: (string | number | null | undefined)[][]) => [header, ...rows].map((row) => row.map(quote).join(",")).join("\n");

export function downloadCsv(filename: string, header: string[], rows: (string | number | null | undefined)[][]) {
  const blob = new Blob([toCsv(header, rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export const printPage = () => window.print();
