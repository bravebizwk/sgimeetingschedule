import { db } from "../src/prisma/db";

export default {
  async fetch(request: Request): Promise<Response> {

    if (request.method !== "GET") {
      return Response.json(
        { success: false, error: "Method Not Allowed" },
        {
          status: 405,
          headers: { Allow: "GET" }
        }
      );
    }

    try {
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
