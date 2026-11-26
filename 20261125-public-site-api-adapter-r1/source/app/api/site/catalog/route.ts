import { NextResponse } from "next/server";
import { getPublicSiteCatalog, publicSiteError } from "../../../../lib/site-public-api";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await getPublicSiteCatalog(), {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (error) {
    const failure = publicSiteError(error);
    return NextResponse.json({ error: failure.code }, {
      status: failure.status,
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  }
}
