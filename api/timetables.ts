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

type TimetableBody = {
  meeting?: {
    localId?: unknown;
    dbTitleId?: unknown;
    title?: unknown;
    date?: unknown;
    time?: unknown;
    place?: unknown;
    totalMinutes?: unknown;
  };
  signboard?: {
    localId?: unknown;
    label?: unknown;
    color?: unknown;
  };
  time?: unknown;
  sortOrder?: unknown;
};

const sendJson = (response: ApiResponse, status: number, payload: unknown) => {
  response.statusCode = status;
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.end(JSON.stringify(payload));
};

const readJsonBody = async (request: ApiRequest): Promise<TimetableBody> => {
  let text = "";
  for await (const chunk of request) {
    text += chunk.toString();
  }
  return JSON.parse(text) as TimetableBody;
};

export default async function handler(request: ApiRequest, response: ApiResponse) {
  const method = request.method ?? "GET";

  if (method !== "GET" && method !== "POST") {
    response.setHeader("Allow", "GET, POST");
    sendJson(response, 405, { success: false, error: "Method Not Allowed" });
    return;
  }

  try {
    if (method === "POST") {
      const body = await readJsonBody(request);
      const meeting = body.meeting;
      const signboard = body.signboard;
      const title = typeof meeting?.title === "string" ? meeting.title.trim() : "";
      const date = typeof meeting?.date === "string" ? meeting.date.trim() : "";
      const time = typeof meeting?.time === "string" ? meeting.time.trim() : "";
      const place = typeof meeting?.place === "string" ? meeting.place.trim() : "";
      const label = typeof signboard?.label === "string" ? signboard.label.trim() : "";
      const color = typeof signboard?.color === "string" ? signboard.color : "#00a651";
      const totalMinutes = typeof meeting?.totalMinutes === "number" ? meeting.totalMinutes : 100;
      const itemTime = typeof body.time === "number" ? body.time : NaN;
      const sortOrder = typeof body.sortOrder === "number" ? body.sortOrder : NaN;
      const dbTitleId = typeof meeting?.dbTitleId === "string" ? meeting.dbTitleId : "";

      if (!title || !date || !time || !label || !Number.isFinite(itemTime) || !Number.isFinite(sortOrder)) {
        sendJson(response, 400, {
          success: false,
          error: "会議タイトル、開催日、開始時刻、項目名、時間、並び順を確認してください",
        });
        return;
      }

      let titleId = dbTitleId;
      if (titleId) {
        const existingTitle = await db.orm.public.Title
          .where({ id: titleId })
          .first();
        if (!existingTitle) titleId = "";
      }
      if (!titleId) {
        const createdTitle = await db.orm.public.Title.create({
          title,
          date,
          time,
          place,
          totalMinutes,
          jobtitle: "",
          jobarea: "",
          jobregion: "",
        });
        titleId = createdTitle.id;
      }

      const existingSignboards = await db.orm.public.Signboard.all();
      const existingSignboard = existingSignboards.find((entry) => entry.label === label);
      const signboardId = existingSignboard?.id ?? (await db.orm.public.Signboard.create({
        label,
        color,
      })).id;

      const timetable = await db.orm.public.Timetable.create({
        titleId,
        signboardId,
        time: itemTime,
        sortOrder,
      });

      sendJson(response, 201, {
        success: true,
        data: { timetable, titleId, signboardId },
      });
      return;
    }

    const records = await db.orm.public.Timetable.all();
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
