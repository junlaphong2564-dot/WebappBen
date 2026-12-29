const HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
};

export async function onRequest({ request }) {
  if (request.method !== "GET") {
    return new Response(JSON.stringify({ error: "Method Not Allowed" }), {
      status: 405,
      headers: { ...HEADERS, allow: "GET" },
    });
  }

  // Test build only: no session, cookie, login, or write path is accepted yet.
  return new Response(JSON.stringify({ error: "ต้องเข้าสู่ระบบผู้ดูแลก่อน" }), {
    status: 401,
    headers: HEADERS,
  });
}
