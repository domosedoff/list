import { NextResponse } from "next/server";
import { getPublicSiteCatalog, publicSiteError } from "../../../../lib/site-public-api";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    if (process.env.NODE_ENV === "development" && process.env.LIST_SITE_SYNTHETIC_FIXTURE === "true") {
      const { syntheticSitePreview } = await import("../../../../lib/site-public-preview-fixture");
      return NextResponse.json(syntheticSitePreview(), {
        headers: { "Cache-Control": "no-store, max-age=0" },
      });
    }
    return NextResponse.json({
      mode: "live",
      consent_version: process.env.LIST_SITE_CONSENT_VERSION || null,
      catalog: await getPublicSiteCatalog(),
    }, {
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
