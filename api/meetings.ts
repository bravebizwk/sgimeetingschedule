import { db } from "../src/prisma/db";

export default {
    async fetch(request: Request): Promise<Response> {
        // GET以外は禁止
        if (request.method !== "GET") {
            return Response.json(
                { success: false, error: "Method Not Allowed" },
                {
                    status: 405,
                    headers: { Allow: "GET" },
                }
            );
        }

        try {
            // Neon PostgreSQLから会議情報を取得
            const meetings = await db.orm.public.Title.all();

            return Response.json(
                {
                    success: true,
                    count: meetings.length,
                    data: meetings,
                },
                {
                    status: 200,
                    headers: {
                        "Cache-Control": "no-store",
                    },
                }
            );
        } catch (error) {
            console.error("Failed to fetch meetings:", error);

            return Response.json(
                {
                    success: false,
                    error: "会議情報の取得に失敗しました。",
                },
                { status: 500 }
            );
        }
    },
};