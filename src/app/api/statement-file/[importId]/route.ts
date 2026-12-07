import { NextResponse } from "next/server";
import { ApiError } from "@/lib/api/client";
import { getStatementFile } from "@/lib/api/banking";

/**
 * The kept statement file of an import: its name and a download link. A route and not a server action, so it never waits in the
 * queue behind the banking figures the page is loading (server actions of one page run one after the other).
 */
export async function GET(_request: Request, context: { params: Promise<{ importId: string }> }) {
  const { importId } = await context.params;
  try {
    return NextResponse.json(await getStatementFile(importId), { headers: { "cache-control": "no-store" } });
  } catch (error) {
    const status = error instanceof ApiError && error.status >= 400 && error.status < 600 ? error.status : 502;
    return NextResponse.json({ file_name: null, url: null }, { status, headers: { "cache-control": "no-store" } });
  }
}
