const VERSION = "aarl-netlify-scaffold-0.1.0";

export default async function handler(request) {
  if (request.method !== "GET") {
    return new Response(JSON.stringify({ ok: false, error: "method_not_allowed" }), {
      status: 405,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
        "allow": "GET",
        "x-content-type-options": "nosniff"
      }
    });
  }

  return new Response(JSON.stringify({
    ok: true,
    service: "AARL Netlify diagnostic function",
    version: VERSION,
    checkedAt: new Date().toISOString(),
    executionEnabled: false,
    walletAccess: false,
    paymentOperations: false,
    persistence: "not_configured",
    status: "diagnostic_only"
  }, null, 2), {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff"
    }
  });
}
