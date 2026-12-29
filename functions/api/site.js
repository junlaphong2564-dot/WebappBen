import site from "../../data/site.test.json";

const HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "public, max-age=30",
  "x-content-type-options": "nosniff",
};

export async function onRequest({ request }) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(JSON.stringify({ error: "Method Not Allowed" }), {
      status: 405,
      headers: { ...HEADERS, allow: "GET, HEAD", "cache-control": "no-store" },
    });
  }

  return new Response(request.method === "HEAD" ? null : JSON.stringify(site), {
    status: 200,
    headers: HEADERS,
  });
}
