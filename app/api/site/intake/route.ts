const headers = {
  "Cache-Control": "no-store, max-age=0",
  "Pragma": "no-cache",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};

export const dynamic = "force-dynamic";

export async function POST(): Promise<Response> {
  return Response.json({ error: "intake_disabled" }, { status: 503, headers });
}
