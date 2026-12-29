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

        const deleted = await db.transaction(async (tx) => {
          const timetables = await tx.orm.public.Timetable
            .where({ signboardId: id })
            .all();

          for (const timetable of timetables) {
            await tx.orm.public.Content
              .where({ timetableId: timetable.id })
              .deleteAll();
          }

          await tx.orm.public.Timetable
            .where({ signboardId: id })
            .deleteAll();

          return tx.orm.public.Signboard
            .where({ id })
            .deleteFirst();
        });

        if (!deleted) {
          return Response.json(
            { success: false, error: "Signboard not found" },
            { status: 404 }
          );
        }

        return Response.json(
          { success: true, data: deleted },
          { status: 200 }
        );
      }

      const records = await db.orm.public.Signboard.all();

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
