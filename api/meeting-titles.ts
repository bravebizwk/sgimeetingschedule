import { db } from "../src/prisma/db.js";

type ApiRequest = {
  method?: string;
  url?: string;
  [Symbol.asyncIterator](): AsyncIterator<Uint8Array | string>;
};

type ApiResponse = {
  statusCode: number;
  setHeader(name: string, value: string): void;
  end(chunk?: string): void;
};

const sendJson = (response: ApiResponse, status: number, payload: unknown) => {
  response.statusCode = status;
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.end(JSON.stringify(payload));
};

const readJsonBody = async (request: ApiRequest): Promise<{ name?: unknown }> => {
  let text = "";
  for await (const chunk of request) {
    text += chunk.toString();
  }
  return JSON.parse(text) as { name?: unknown };
};

export default async function handler(request: ApiRequest, response: ApiResponse) {
  const method = request.method ?? "GET";

  if (method !== "GET" && method !== "POST" && method !== "DELETE") {
    response.setHeader("Allow", "GET, POST, DELETE");
    sendJson(response, 405, { success: false, error: "Method Not Allowed" });
    return;
  }

  try {
    if (method === "POST") {
      const body = await readJsonBody(request);
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (!name) {
        sendJson(response, 400, { success: false, error: "name is required" });
        return;
      }

      const created = await db.orm.public.MeetingTitle.create({ name });
      sendJson(response, 201, { success: true, data: created });
      return;
    }

    if (method === "DELETE") {
      const id = new URL(request.url ?? "/", "http://localhost").searchParams.get("id");
      if (!id) {
        sendJson(response, 400, { success: false, error: "id is required" });
        return;
      }

      const deleted = await db.orm.public.MeetingTitle
        .where({ id })
        .deleteFirst();

      if (!deleted) {
        sendJson(response, 404, { success: false, error: "Meeting title not found" });
        return;
      }

      sendJson(response, 200, { success: true, data: deleted });
      return;
    }

    const records = await db.orm.public.MeetingTitle.all();
    response.setHeader("Cache-Control", "no-store");
    sendJson(response, 200, {
      success: true,
      count: records.length,
      data: records,
    });
  } catch (error) {
    console.error("API Error:", error);
    sendJson(response, 500, {
      success: false,
      error: "Database fetch failed",
    });
  }
}
