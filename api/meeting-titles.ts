import { db } from "../src/prisma/db";

export default {
  async fetch(request: Request): Promise<Response> {

    if (request.method !== "GET" && request.method !== "DELETE") {
      return Response.json(
        { success: false, error: "Method Not Allowed" },
        {
          status: 405,
          headers: { Allow: "GET, DELETE" }
        }
      );
    }

    try {
      if (request.method === "DELETE") {
        const id = new URL(request.url).searchParams.get("id");
        if (!id) {
          return Response.json(
            { success: false, error: "id is required" },
            { status: 400 }
          );
        }

        const deleted = await db.orm.public.MeetingTitle
          .where({ id })
          .deleteFirst();

        if (!deleted) {
          return Response.json(
            { success: false, error: "Meeting title not found" },
            { status: 404 }
          );
        }

        return Response.json(
          { success: true, data: deleted },
          { status: 200 }
        );
      }

      const records = await db.orm.public.MeetingTitle.all();

      return Response.json(
        {
          success: true,
          count: records.length,
          data: records
        },
        {
          status: 200,
          headers: {
            "Cache-Control": "no-store"
          }
        }
      );

    } catch (error) {
      console.error("API Error:", error);

      return Response.json(
        {
          success: false,
          error: "Database fetch failed"
        },
        { status: 500 }
      );
    }
  }
};
