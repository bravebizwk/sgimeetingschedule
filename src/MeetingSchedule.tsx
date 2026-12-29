import { useEffect, useRef, useState, type DragEvent, type FormEvent } from "react";
import "./MeetingSchedule.scss";

type Meeting = {
  id: string;
  dbTitleId?: string;
  title: string;
  date: string;
  time: string;
  place: string;
  totalMinutes: number;
};

type Signboard = {
  id: string;
  label: string;
  color?: string;
};

type TimetableItem = {
  id: string;
  meetingId: string;
  signboardId: string;
  time: number;
  sortOrder: number;
};

type MeetingTitle = {
  id: string;
  name: string;
};

type ContentTitle = {
  id: string;
  name: string;
};

type TimetableContent = {
  id: string;
  timetableId: string;
  person: string;
  content: string;
  url: string;
  manuscript: string;
};

const MEETINGS_KEY = "meeting_schedule_meetings_v1";
const SIGNBOARDS_KEY = "meeting_schedule_signboards_v1";
const TIMETABLE_KEY = "meeting_schedule_timetable_v1";
const MEETING_TITLES_KEY = "meeting_schedule_titles_v1";
const CONTENTS_KEY = "meeting_schedule_contents_v1";

const signboardColors = ["#00a651", "#ff0000", "#0000ff", "#ff00aa", "#ff8c00", "#008b8b"];

const randomSignboardColor = () =>
  signboardColors[Math.floor(Math.random() * signboardColors.length)];

const defaultSignboards: Signboard[] = [
  { id: "opening", label: "開会", color: randomSignboardColor() },
  { id: "chair", label: "会長挨拶", color: randomSignboardColor() },
  { id: "report", label: "活動報告", color: randomSignboardColor() },
  { id: "discussion", label: "協議事項", color: randomSignboardColor() },
  { id: "closing", label: "閉会", color: randomSignboardColor() },
];

const defaultMeetings: Meeting[] = [
  { id: "meeting-1", title: "定例総会", date: "2026-12-28", time: "09:00", place: "会議室", totalMinutes: 100 },
];

const defaultMeetingTitles: MeetingTitle[] = [
  { id: "title-1", name: "定例総会" },
];

function loadArray<T>(key: string, fallback: T[]): T[] {
  const stored = localStorage.getItem(key);
  if (!stored) return fallback;
  try {
    const parsed = JSON.parse(stored);
    return Array.isArray(parsed) ? parsed as T[] : fallback;
  } catch {
    return fallback;
  }
}

async function readJsonResponse<T>(response: Response): Promise<T> {
  const text = await response.text();
  let payload: T;
  try {
    payload = JSON.parse(text) as T;
  } catch {
    throw new Error(`HTTP ${response.status}: ${text.slice(0, 120) || "空のレスポンス"}`);
  }
  return payload;
}

function addMinutesToTime(time: string, minutes: number) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!match) return time;
  const startMinutes = Number(match[1]) * 60 + Number(match[2]);
  const total = startMinutes + minutes;
  const normalized = ((total % 1440) + 1440) % 1440;
  return `${Math.floor(normalized / 60)}:${String(normalized % 60).padStart(2, "0")}`;
}

function formatClock(time: string) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time);
  return match ? `${Number(match[1])}:${match[2]}` : time;
}

function escapeCsv(value: string | number) {
  const text = String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

export default function MeetingSchedule() {
  const [meetings, setMeetings] = useState<Meeting[]>(() =>
    loadArray<Meeting>(MEETINGS_KEY, defaultMeetings).map((meeting) => ({
      ...meeting,
      totalMinutes: meeting.totalMinutes ?? 100,
    })),
  );
  const [meetingTitles, setMeetingTitles] = useState<MeetingTitle[]>(() => loadArray(MEETING_TITLES_KEY, defaultMeetingTitles));
  const [signboards, setSignboards] = useState<Signboard[]>(() => loadArray(SIGNBOARDS_KEY, defaultSignboards));
  const [items, setItems] = useState<TimetableItem[]>(() => loadArray(TIMETABLE_KEY, [
    { id: "item-1", meetingId: "meeting-1", signboardId: "opening", time: 5, sortOrder: 0 },
    { id: "item-2", meetingId: "meeting-1", signboardId: "chair", time: 10, sortOrder: 1 },
    { id: "item-3", meetingId: "meeting-1", signboardId: "report", time: 20, sortOrder: 2 },
    { id: "item-4", meetingId: "meeting-1", signboardId: "discussion", time: 60, sortOrder: 3 },
    { id: "item-5", meetingId: "meeting-1", signboardId: "closing", time: 5, sortOrder: 4 },
  ]));
  const [meetingDraftOpen, setMeetingDraftOpen] = useState(false);
  const [meetingTitleDraftOpen, setMeetingTitleDraftOpen] = useState(false);
  const [signboardDraftOpen, setSignboardDraftOpen] = useState(false);
  const [meetingTitleListOpen, setMeetingTitleListOpen] = useState(false);
  const [signboardListOpen, setSignboardListOpen] = useState(false);
  const [meetingTitleDeleteId, setMeetingTitleDeleteId] = useState("");
  const [signboardDeleteId, setSignboardDeleteId] = useState("");
  const [meetingTitleDbRows, setMeetingTitleDbRows] = useState<MeetingTitle[]>([]);
  const [signboardDbRows, setSignboardDbRows] = useState<ContentTitle[]>([]);
  const [meetingTitleDbLoading, setMeetingTitleDbLoading] = useState(false);
  const [signboardDbLoading, setSignboardDbLoading] = useState(false);
  const [meetingTitleDbError, setMeetingTitleDbError] = useState("");
  const [signboardDbError, setSignboardDbError] = useState("");
  const [itemDraftOpen, setItemDraftOpen] = useState(false);
  const [itemDbError, setItemDbError] = useState("");
  const [contentDraftOpen, setContentDraftOpen] = useState(false);
  const [contents, setContents] = useState<TimetableContent[]>(() => loadArray(CONTENTS_KEY, []));
  const [selectedTimetableId, setSelectedTimetableId] = useState("");
  const [showAllContents, setShowAllContents] = useState(false);
  const [contentDraft, setContentDraft] = useState({ person: "", content: "", url: "", manuscript: "" });
  const [activeMeetingId, setActiveMeetingId] = useState("");
  const [meetingDraft, setMeetingDraft] = useState({ title: meetingTitles[0]?.name ?? "", date: "", time: "09:00", place: "", totalMinutes: 100 });
  const [meetingTitleDraft, setMeetingTitleDraft] = useState("");
  const [signboardDraft, setSignboardDraft] = useState("");
  const [itemDraft, setItemDraft] = useState({ signboardId: signboards[0]?.id ?? "", time: 5 });
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const kanbanHeaderRef = useRef<HTMLDivElement>(null);
  const meetingWorkspaceRef = useRef<HTMLDivElement>(null);

  useEffect(() => localStorage.setItem(MEETINGS_KEY, JSON.stringify(meetings)), [meetings]);
  useEffect(() => localStorage.setItem(MEETING_TITLES_KEY, JSON.stringify(meetingTitles)), [meetingTitles]);
  useEffect(() => {
    setSignboards((current) => {
      const normalized = current.map((signboard) =>
        signboard.color ? signboard : { ...signboard, color: randomSignboardColor() },
      );
      return normalized.some((signboard, index) => signboard !== current[index])
        ? normalized
        : current;
    });
  }, []);
  useEffect(() => localStorage.setItem(SIGNBOARDS_KEY, JSON.stringify(signboards)), [signboards]);
  useEffect(() => localStorage.setItem(TIMETABLE_KEY, JSON.stringify(items)), [items]);
  useEffect(() => localStorage.setItem(CONTENTS_KEY, JSON.stringify(contents)), [contents]);
  useEffect(() => {
    if (activeMeetingId && !meetings.some((meeting) => meeting.id === activeMeetingId)) {
      setActiveMeetingId("");
    }
  }, [meetings, activeMeetingId]);
  useEffect(() => {
    const header = kanbanHeaderRef.current;
    const workspace = meetingWorkspaceRef.current;
    if (!header || !workspace) return;

    const updateHeaderHeight = () => {
      workspace.style.setProperty("--kanban-header-height", `${header.offsetHeight}px`);
    };
    updateHeaderHeight();

    const observer = new ResizeObserver(updateHeaderHeight);
    observer.observe(header);
    window.addEventListener("resize", updateHeaderHeight);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateHeaderHeight);
    };
  }, [activeMeetingId]);

  const addMeeting = (event: FormEvent) => {
    event.preventDefault();
    if (!meetingDraft.title.trim()) return;
    const meeting: Meeting = {
      id: crypto.randomUUID(),
      title: meetingDraft.title.trim(),
      date: meetingDraft.date,
      time: meetingDraft.time,
      place: meetingDraft.place.trim(),
      totalMinutes: Math.max(0, meetingDraft.totalMinutes),
    };
    setMeetings((current) => [...current, meeting]);
    setActiveMeetingId(meeting.id);
    setMeetingDraft({ title: meetingTitles[0]?.name ?? "", date: "", time: "09:00", place: "", totalMinutes: 100 });
    setMeetingDraftOpen(false);
  };

  const addMeetingTitle = async (event: FormEvent) => {
    event.preventDefault();
    if (!meetingTitleDraft.trim()) return;
    setMeetingTitleDbError("");
    try {
      const response = await fetch("/api/meeting-titles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: meetingTitleDraft.trim() }),
      });
      const payload = await readJsonResponse<{ success?: boolean; error?: string; data?: MeetingTitle }>(response);
      if (!response.ok || payload.success !== true || !payload.data) {
        throw new Error(payload.error ?? "会議名の保存に失敗しました");
      }
      const title = payload.data;
      setMeetingTitles((current) => [...current, title]);
      setMeetingDraft((current) => ({ ...current, title: title.name }));
      setMeetingTitleDraft("");
      setMeetingTitleDraftOpen(false);
      setMeetingTitleListOpen(false);
      setMeetingTitleDeleteId("");
    } catch (error) {
      setMeetingTitleDbError(error instanceof Error ? error.message : "会議名の保存に失敗しました");
    }
  };

  const addSignboard = async (event: FormEvent) => {
    event.preventDefault();
    if (!signboardDraft.trim()) return;
    setSignboardDbError("");
    try {
      const response = await fetch("/api/content-titles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: signboardDraft.trim() }),
      });
      const payload = await readJsonResponse<{ success?: boolean; error?: string; data?: ContentTitle }>(response);
      if (!response.ok || payload.success !== true || !payload.data) {
        throw new Error(payload.error ?? "看板・項目名の保存に失敗しました");
      }
      const signboard = {
        id: payload.data.id,
        label: payload.data.name,
        color: randomSignboardColor(),
      };
      setSignboards((current) => [...current, signboard]);
      setItemDraft((current) => ({ ...current, signboardId: signboard.id }));
      setSignboardDraft("");
      setSignboardDraftOpen(false);
      setSignboardListOpen(false);
      setSignboardDeleteId("");
    } catch (error) {
      setSignboardDbError(error instanceof Error ? error.message : "看板・項目名の保存に失敗しました");
    }
  };

  const closeMeetingTitleDraft = () => {
    setMeetingTitleDraftOpen(false);
    setMeetingTitleListOpen(false);
    setMeetingTitleDeleteId("");
  };

  const closeSignboardDraft = () => {
    setSignboardDraftOpen(false);
    setSignboardListOpen(false);
    setSignboardDeleteId("");
  };

  const fetchMeetingTitlesFromDb = async () => {
    setMeetingTitleDbLoading(true);
    setMeetingTitleDbError("");
    try {
      const response = await fetch("/api/meeting-titles", { cache: "no-store" });
      const payload = await readJsonResponse<{ success?: boolean; error?: string; data?: MeetingTitle[] }>(response);
      if (!response.ok || payload.success !== true || !Array.isArray(payload.data)) {
        throw new Error(payload.error ?? "会議名一覧の取得に失敗しました");
      }
      setMeetingTitleDbRows(payload.data);
    } catch (error) {
      setMeetingTitleDbError(error instanceof Error ? error.message : "会議名一覧の取得に失敗しました");
    } finally {
      setMeetingTitleDbLoading(false);
    }
  };

  const fetchSignboardsFromDb = async () => {
    setSignboardDbLoading(true);
    setSignboardDbError("");
    try {
      const response = await fetch("/api/content-titles", { cache: "no-store" });
      const payload = await readJsonResponse<{ success?: boolean; error?: string; data?: ContentTitle[] }>(response);
      if (!response.ok || payload.success !== true || !Array.isArray(payload.data)) {
        throw new Error(payload.error ?? "看板・項目名一覧の取得に失敗しました");
      }
      setSignboardDbRows(payload.data);
    } catch (error) {
      setSignboardDbError(error instanceof Error ? error.message : "看板・項目名一覧の取得に失敗しました");
    } finally {
      setSignboardDbLoading(false);
    }
  };

  const deleteMeetingTitle = async () => {
    if (!meetingTitleDeleteId) return;
    setMeetingTitleDbError("");
    try {
      const response = await fetch(`/api/meeting-titles?id=${encodeURIComponent(meetingTitleDeleteId)}`, { method: "DELETE" });
      const payload = await readJsonResponse<{ success?: boolean; error?: string }>(response);
      if (!response.ok || payload.success !== true) {
        throw new Error(payload.error ?? "会議名の削除に失敗しました");
      }
      setMeetingTitleDbRows((current) => current.filter((title) => title.id !== meetingTitleDeleteId));
      setMeetingTitleDeleteId("");
    } catch (error) {
      setMeetingTitleDbError(error instanceof Error ? error.message : "会議名の削除に失敗しました");
    }
  };

  const deleteSignboard = async () => {
    if (!signboardDeleteId) return;
    setSignboardDbError("");
    try {
      const response = await fetch(`/api/content-titles?id=${encodeURIComponent(signboardDeleteId)}`, { method: "DELETE" });
      const payload = await readJsonResponse<{ success?: boolean; error?: string }>(response);
      if (!response.ok || payload.success !== true) {
        throw new Error(payload.error ?? "看板・項目名の削除に失敗しました");
      }
      setSignboardDbRows((current) => current.filter((signboard) => signboard.id !== signboardDeleteId));
      setSignboardDeleteId("");
    } catch (error) {
      setSignboardDbError(error instanceof Error ? error.message : "看板・項目名の削除に失敗しました");
    }
  };

  const addItem = async (event: FormEvent) => {
    event.preventDefault();
    if (!activeMeetingId || !itemDraft.signboardId) return;
    const meeting = meetings.find((entry) => entry.id === activeMeetingId);
    const signboard = signboards.find((entry) => entry.id === itemDraft.signboardId);
    if (!meeting || !signboard) return;
    setItemDbError("");
    const meetingItems = items.filter((item) => item.meetingId === activeMeetingId);
    try {
      const response = await fetch("/api/timetables", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          meeting: {
            localId: meeting.id,
            dbTitleId: meeting.dbTitleId,
            title: meeting.title,
            date: meeting.date,
            time: meeting.time,
            place: meeting.place,
            totalMinutes: meeting.totalMinutes,
          },
          signboard: {
            localId: signboard.id,
            label: signboard.label,
            color: signboard.color,
          },
          time: Math.max(0, itemDraft.time),
          sortOrder: meetingItems.length,
        }),
      });
      const payload = await readJsonResponse<{ success?: boolean; error?: string; data?: { titleId: string } }>(response);
      if (!response.ok || payload.success !== true || !payload.data) {
        throw new Error(payload.error ?? "項目の保存に失敗しました");
      }
      setMeetings((current) => current.map((entry) =>
        entry.id === activeMeetingId ? { ...entry, dbTitleId: payload.data?.titleId } : entry,
      ));
      setItems((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          meetingId: activeMeetingId,
          signboardId: itemDraft.signboardId,
          time: Math.max(0, itemDraft.time),
          sortOrder: meetingItems.length,
        },
      ]);
      setItemDraftOpen(false);
    } catch (error) {
      setItemDbError(error instanceof Error ? error.message : "項目の保存に失敗しました");
    }
  };

  const signboardLabel = (id: string) => signboards.find((signboard) => signboard.id === id)?.label ?? "未設定";
  const signboardColor = (id: string) => signboards.find((signboard) => signboard.id === id)?.color ?? signboardColors[0];

  const openContentEditor = (meetingId: string) => {
    setActiveMeetingId(meetingId);
    setShowAllContents(false);
    setSelectedTimetableId("");
    setContentDraft({ person: "", content: "", url: "", manuscript: "" });
    setContentDraftOpen(true);
  };

  const saveContent = (event: FormEvent) => {
    event.preventDefault();
    if (!selectedTimetableId) return;
    setContents((current) => {
      const existing = current.find((entry) => entry.timetableId === selectedTimetableId);
      if (existing) {
        return current.map((entry) =>
          entry.timetableId === selectedTimetableId ? { ...entry, ...contentDraft } : entry,
        );
      }
      return [
        ...current,
        { id: crypto.randomUUID(), timetableId: selectedTimetableId, ...contentDraft },
      ];
    });
    setContentDraftOpen(false);
  };

  const selectedContent = contents.find((entry) => entry.timetableId === selectedTimetableId);
  const activeMeetingItems = items
    .filter((item) => item.meetingId === activeMeetingId)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const selectContentTimetable = (timetableId: string) => {
    setSelectedTimetableId(timetableId);
    const existing = contents.find((entry) => entry.timetableId === timetableId);
    setContentDraft({
      person: existing?.person ?? "",
      content: existing?.content ?? "",
      url: existing?.url ?? "",
      manuscript: existing?.manuscript ?? "",
    });
  };

  const moveItem = (itemId: string, targetMeetingId: string, targetItemId?: string) => {
    setItems((current) => {
      const dragged = current.find((item) => item.id === itemId);
      if (!dragged) return current;

      const sourceMeetingId = dragged.meetingId;
      const sourceRemaining = current
        .filter((item) => item.meetingId === sourceMeetingId && item.id !== itemId)
        .sort((a, b) => a.sortOrder - b.sortOrder);
      const destinationRemaining = current
        .filter((item) => item.meetingId === targetMeetingId && item.id !== itemId)
        .sort((a, b) => a.sortOrder - b.sortOrder);

      const targetIndex = targetItemId
        ? destinationRemaining.findIndex((item) => item.id === targetItemId)
        : -1;
      const insertIndex = targetIndex >= 0 ? targetIndex : destinationRemaining.length;
      destinationRemaining.splice(insertIndex, 0, { ...dragged, meetingId: targetMeetingId });

      const untouched = current.filter(
        (item) =>
          item.meetingId !== sourceMeetingId &&
          item.meetingId !== targetMeetingId,
      );
      const sourceItems = sourceMeetingId === targetMeetingId
        ? destinationRemaining
        : sourceRemaining;

      const sourceMapped = sourceItems.map((item, sortOrder) => ({
        ...item,
        meetingId: sourceMeetingId,
        sortOrder,
      }));
      const destinationMapped = sourceMeetingId === targetMeetingId
        ? []
        : destinationRemaining.map((item, sortOrder) => ({
            ...item,
            meetingId: targetMeetingId,
            sortOrder,
          }));

      return sourceMeetingId === targetMeetingId
        ? [...untouched, ...sourceMapped]
        : [...untouched, ...sourceMapped, ...destinationMapped];
    });
  };

  const handleDragStart = (event: DragEvent<HTMLElement>, itemId: string) => {
    setDraggedItemId(itemId);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", itemId);
  };

  const handleDrop = (event: DragEvent<HTMLElement>, meetingId: string, targetItemId?: string) => {
    event.preventDefault();
    event.stopPropagation();
    const itemId = event.dataTransfer.getData("text/plain") || draggedItemId;
    if (itemId) moveItem(itemId, meetingId, targetItemId);
    setDraggedItemId(null);
  };

  const downloadCsv = () => {
    const rows: (string | number)[][] = [["会議タイトル", "開催日", "開始時刻", "開催場所", "看板", "所要時間（分）", "経過時間"]];
    meetings.forEach((meeting) => {
      const meetingItems = items
        .filter((item) => item.meetingId === meeting.id)
        .sort((a, b) => a.sortOrder - b.sortOrder);
      let elapsed = 0;
      meetingItems.forEach((item) => {
        rows.push([
          meeting.title,
          meeting.date,
          meeting.time,
          meeting.place,
          signboardLabel(item.signboardId),
          item.time,
          addMinutesToTime(meeting.time, elapsed),
        ]);
        elapsed += item.time;
      });
    });
    const csv = "\uFEFF" + rows.map((row) => row.map(escapeCsv).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "会議進行表.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="kanban-view">
      <header className="kanban-header">
        <label className="meeting-selector">
          <select
            value={activeMeetingId}
            onChange={(event) => setActiveMeetingId(event.target.value)}
            disabled={meetings.length === 0}
          >
            <option value="" disabled>選択クリック</option>
            {meetings.map((meeting) => (
              <option value={meeting.id} key={meeting.id}>{meeting.title}{meeting.date ? ` ${meeting.date}` : ""}</option>
            ))}
          </select>
        </label>
        <div className="kanban-header-actions">
          <button className="kanban-btn kanban-btn-cyan" type="button" onClick={() => setMeetingDraftOpen(true)}>会合追加</button>
          <button className="kanban-btn kanban-btn-pink" type="button" onClick={() => setMeetingTitleDraftOpen(true)}>会合名追加</button>
          <button className="kanban-btn kanban-btn-lime" type="button" onClick={() => setSignboardDraftOpen(true)}>内容追加</button>
          <button className="kanban-btn kanban-btn-purple" type="button" onClick={downloadCsv}>CSV DL</button>
        </div>
      </header>

      <div className="meeting-workspace" ref={meetingWorkspaceRef}>
      <main className="kanban-board">
        {meetings.filter((meeting) => meeting.id === activeMeetingId).map((meeting) => {
          const meetingItems = items
            .filter((item) => item.meetingId === meeting.id)
            .sort((a, b) => a.sortOrder - b.sortOrder);
          const total = meetingItems.reduce((sum, item) => sum + item.time, 0);
          return (
            <section className="kanban-column" key={meeting.id}>
              <header className="kanban-column-header" ref={kanbanHeaderRef}>

                {/* 左カラム：会議情報 */}
                <div
                  className="kanban-header-left"
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setShowAllContents((current) => {
                      const next = !current;
                      if (!next) setSelectedTimetableId("");
                      if (next) setSelectedTimetableId("");
                      return next;
                    });
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setShowAllContents((current) => {
                        const next = !current;
                        setSelectedTimetableId("");
                        return next;
                      });
                    }
                  }}
                >
                  <span className="kanban-column-title">
                    {meeting.title}
                  </span>

                  <span className="kanban-column-time">
                    {meeting.date} 
                  </span>
                  <span className="kanban-column-time">
                    {formatClock(meeting.time)}
                  </span>
                  <span className="kanban-column-date">
                    {meeting.place}
                  </span>
                </div>

                <div className="kanban-header-right-stack">
                  {/* 右上カラム：時間情報 */}
                  <div className="kanban-header-center">
                    <span className="kanban-column-total">
                      合計{meeting.totalMinutes}分
                    </span>

                    <span className="kanban-column-remaining">
                      あと {Math.max(meeting.totalMinutes - total, 0)}分
                    </span>
                  </div>

                  {/* 右下カラム：追加ボタン */}
                  <div className="kanban-header-right">
                    <button
                      className="kanban-inline-add1"
                      type="button"
                      onClick={() => {
                        setActiveMeetingId(meeting.id);
                        setItemDbError("");
                        setItemDraftOpen(true);
                      }}
                    >
                      +項目追加
                    </button>
                    <button
                      className="kanban-inline-add"
                      type="button"
                      onClick={() => openContentEditor(meeting.id)}
                    >
                      +内容追加
                    </button>
                  </div>
                </div>

              </header>
              <div
                className="kanban-card-list"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => handleDrop(event, meeting.id)}
              >
                {meetingItems.map((item, index) => {
                  const elapsed = meetingItems
                    .slice(0, index)
                    .reduce((sum, current) => sum + current.time, 0);
                  return (
                    <div
                      className={`meeting-card-layout ${draggedItemId === item.id ? "dragging" : ""}`}
                      key={item.id}
                      draggable
                      onDragStart={(event) => handleDragStart(event, item.id)}
                      onDragEnd={() => setDraggedItemId(null)}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={(event) => handleDrop(event, meeting.id, item.id)}
                    >
                      <span className="meeting-elapsed">{addMinutesToTime(meeting.time, elapsed)}</span>
                      <article className="kanban-card" style={{ borderLeftColor: signboardColor(item.signboardId) }}>
                        <div
                          className="kanban-card-left"
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            setShowAllContents(false);
                            setSelectedTimetableId(item.id);
                          }}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              setShowAllContents(false);
                              setSelectedTimetableId(item.id);
                            }
                          }}
                        >
                          <span>{signboardLabel(item.signboardId)}</span>
                        </div>
                        <div className="kanban-card-right">
                          <span>{item.time}分</span>
                        </div>
                  
                      </article>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </main>
        {(showAllContents || selectedTimetableId) && (
          <aside className="meeting-content-panel">
            {showAllContents ? (
              <div className="meeting-content-all">
                {activeMeetingItems.map((item) => {
                  const content = contents.find((entry) => entry.timetableId === item.id);
                  return (
                    <section className="meeting-content-entry" key={item.id}>
                      {/* 左カラム (20%): 一番上から開始 */}
                      <div className="entry-col-left">
                        <h4>{signboardLabel(item.signboardId)}</h4>
                      </div>

                      {/* 中カラム: 少し下から開始 */}
                      <dl className="entry-col-center">
                        <dt>内容</dt>
                        <dd>{content?.content || ""}</dd>
                        <dt>原稿</dt>
                        <dd>{content?.manuscript || ""}</dd>
                        <dt>URL</dt><dd>{content?.url ? <a href={content.url} target="_blank" rel="noreferrer">{content.url}</a> : ""}</dd>
                      </dl>

                      {/* 右カラム: 少し下から開始 */}
                      <dl className="entry-col-right">
                        <dt>TIME</dt>
                        <dd>{item.time || ""}</dd>
                        <dt>担当者</dt>
                        <dd>{content?.person || ""}</dd>
                      </dl>
                    </section>
                  );
                })}
              </div>
            ) : selectedContent ? (
              <div className="meeting-content-single">
                <h3>{signboardLabel(activeMeetingItems.find((item) => item.id === selectedTimetableId)?.signboardId ?? "")}</h3>
                <dl>
                  <dt>担当者</dt><dd>{selectedContent.person || ""}</dd>
                  <dt>内容</dt><dd>{selectedContent.content || ""}</dd>
                  <dt>原稿</dt><dd>{selectedContent.manuscript || ""}</dd>
                  <dt>URL</dt><dd>{selectedContent.url ? <a href={selectedContent.url} target="_blank" rel="noreferrer">{selectedContent.url}</a> : ""}</dd>
                </dl>
              </div>
            ) : (
              <p>項目内容はまだありません。</p>
            )}
          </aside>
        )}
      </div>

      {meetingDraftOpen && (
        <div className="kanban-modal-overlay" role="presentation" onMouseDown={() => setMeetingDraftOpen(false)}>
          <form className="kanban-modal" onSubmit={addMeeting} onMouseDown={(event) => event.stopPropagation()}>
            <header className="kanban-modal-header"><h3>会合追加</h3></header>
            <div className="kanban-modal-body">
              <div className="kanban-field">
                <label>会議タイトル</label>
                {meetingTitles.length > 0 ? (
                  <select required value={meetingDraft.title} onChange={(event) => setMeetingDraft({ ...meetingDraft, title: event.target.value })}>
                    {meetingTitles.map((title) => <option value={title.name} key={title.id}>{title.name}</option>)}
                  </select>
                ) : (
                  <input required value={meetingDraft.title} onChange={(event) => setMeetingDraft({ ...meetingDraft, title: event.target.value })} />
                )}
              </div>
              <div className="kanban-form-grid">
                <div className="kanban-field"><label>開催日</label><input type="date" value={meetingDraft.date} onChange={(event) => setMeetingDraft({ ...meetingDraft, date: event.target.value })} /></div>
                <div className="kanban-field"><label>開始時刻</label><input type="time" value={meetingDraft.time} onChange={(event) => setMeetingDraft({ ...meetingDraft, time: event.target.value })} /></div>
              </div>
              <div className="kanban-field"><label>開催場所</label><input value={meetingDraft.place} onChange={(event) => setMeetingDraft({ ...meetingDraft, place: event.target.value })} /></div>
              <div className="kanban-field">
                <label>全体時間（分）</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  required
                  value={meetingDraft.totalMinutes}
                  onChange={(event) => setMeetingDraft({ ...meetingDraft, totalMinutes: Number(event.target.value) })}
                />
              </div>
            </div>
            <footer className="kanban-modal-footer">
              <button className="kanban-btn" type="button" onClick={() => setMeetingDraftOpen(false)}>キャンセル</button>
              <button className="kanban-btn kanban-btn-green" type="submit">保存</button>
            </footer>
          </form>
        </div>
      )}

      {meetingTitleDraftOpen && (
        <div className="kanban-modal-overlay" role="presentation" onMouseDown={closeMeetingTitleDraft}>
          <form className="kanban-modal" onSubmit={addMeetingTitle} onMouseDown={(event) => event.stopPropagation()}>
            <header className="kanban-modal-header"><h3>会合名追加</h3></header>
            <div className="kanban-modal-body">
              <div className="kanban-field"><label>会議名</label><input required value={meetingTitleDraft} onChange={(event) => setMeetingTitleDraft(event.target.value)} /></div>
              {meetingTitleDbError && <p role="alert">{meetingTitleDbError}</p>}
              {meetingTitleListOpen && (
                <div className="kanban-delete-list">
                  <label>保存済みの会議名</label>
                  {meetingTitleDbLoading ? <p>一覧を取得しています...</p> : meetingTitleDbRows.length > 0 ? meetingTitleDbRows.map((title) => (
                    <label className={`kanban-delete-row ${meetingTitleDeleteId === title.id ? "selected" : ""}`} key={title.id}>
                      <input
                        type="radio"
                        name="meeting-title-delete"
                        checked={meetingTitleDeleteId === title.id}
                        onChange={() => setMeetingTitleDeleteId(title.id)}
                      />
                      <span>{title.name}</span>
                    </label>
                  )) : <p>保存済みの会議名はありません。</p>}
                  {meetingTitleDbError && <p role="alert">{meetingTitleDbError}</p>}
                  <button className="kanban-btn kanban-btn-red" type="button" disabled={!meetingTitleDeleteId || meetingTitleDbLoading} onClick={() => void deleteMeetingTitle()}>選択項目を削除</button>
                </div>
              )}
            </div>
            <footer className="kanban-modal-footer">
              <button className="kanban-btn" type="button" onClick={closeMeetingTitleDraft}>キャンセル</button>
              <div className="kanban-modal-actions">
                <button className="kanban-btn" type="button" onClick={() => {
                  if (meetingTitleListOpen) {
                    setMeetingTitleListOpen(false);
                  } else {
                    setMeetingTitleDeleteId("");
                    setMeetingTitleListOpen(true);
                    void fetchMeetingTitlesFromDb();
                  }
                }}>編集</button>
                <button className="kanban-btn kanban-btn-green" type="submit">保存</button>
              </div>
            </footer>
          </form>
        </div>
      )}

      {signboardDraftOpen && (
        <div className="kanban-modal-overlay" role="presentation" onMouseDown={closeSignboardDraft}>
          <form className="kanban-modal" onSubmit={addSignboard} onMouseDown={(event) => event.stopPropagation()}>
            <header className="kanban-modal-header"><h3>内容追加</h3></header>
            <div className="kanban-modal-body">
              <div className="kanban-field"><label>看板・項目名</label><input required value={signboardDraft} onChange={(event) => setSignboardDraft(event.target.value)} /></div>
              {!signboardListOpen && signboardDbError && <p role="alert">{signboardDbError}</p>}
              {signboardListOpen && (
                <div className="kanban-delete-list">
                  <label>保存済みの看板・項目名</label>
                  {signboardDbLoading ? <p>一覧を取得しています...</p> : signboardDbRows.length > 0 ? signboardDbRows.map((signboard) => (
                    <label className={`kanban-delete-row ${signboardDeleteId === signboard.id ? "selected" : ""}`} key={signboard.id}>
                      <input
                        type="radio"
                        name="signboard-delete"
                        checked={signboardDeleteId === signboard.id}
                        onChange={() => setSignboardDeleteId(signboard.id)}
                      />
                      <span>{signboard.name}</span>
                    </label>
                  )) : <p>保存済みの看板・項目名はありません。</p>}
                  {signboardDbError && <p role="alert">{signboardDbError}</p>}
                  <button className="kanban-btn kanban-btn-red" type="button" disabled={!signboardDeleteId || signboardDbLoading} onClick={() => void deleteSignboard()}>選択項目を削除</button>
                </div>
              )}
            </div>
            <footer className="kanban-modal-footer">
              <button className="kanban-btn" type="button" onClick={closeSignboardDraft}>キャンセル</button>
              <div className="kanban-modal-actions">
                <button className="kanban-btn" type="button" onClick={() => {
                  if (signboardListOpen) {
                    setSignboardListOpen(false);
                  } else {
                    setSignboardDeleteId("");
                    setSignboardListOpen(true);
                    void fetchSignboardsFromDb();
                  }
                }}>編集</button>
                <button className="kanban-btn kanban-btn-green" type="submit">保存</button>
              </div>
            </footer>
          </form>
        </div>
      )}

      {itemDraftOpen && (
        <div className="kanban-modal-overlay" role="presentation" onMouseDown={() => setItemDraftOpen(false)}>
          <form className="kanban-modal" onSubmit={addItem} onMouseDown={(event) => event.stopPropagation()}>
            <header className="kanban-modal-header"><h3>進行項目を追加</h3></header>
            <div className="kanban-modal-body">
              <div className="kanban-field">
                <label>看板・項目名</label>
                <select value={itemDraft.signboardId} onChange={(event) => setItemDraft({ ...itemDraft, signboardId: event.target.value })}>
                  {signboards.map((signboard) => <option value={signboard.id} key={signboard.id}>{signboard.label}</option>)}
                </select>
              </div>
              <div className="kanban-field"><label>所要時間（分）</label><input type="number" min="0" step="1" value={itemDraft.time} onChange={(event) => setItemDraft({ ...itemDraft, time: Number(event.target.value) })} /></div>
              {itemDbError && <p role="alert">{itemDbError}</p>}
            </div>
            <footer className="kanban-modal-footer">
              <button className="kanban-btn" type="button" onClick={() => setItemDraftOpen(false)}>キャンセル</button>
              <button className="kanban-btn kanban-btn-green" type="submit">追加</button>
            </footer>
          </form>
        </div>
      )}

      {contentDraftOpen && (
        <div className="kanban-modal-overlay" role="presentation" onMouseDown={() => setContentDraftOpen(false)}>
          <form className="kanban-modal" onSubmit={saveContent} onMouseDown={(event) => event.stopPropagation()}>
            <header className="kanban-modal-header"><h3>項目編集</h3></header>
            <div className="kanban-modal-body">
              <div className="content-timetable-picker">
                <label>項目を選択</label>
                <div className="content-timetable-cards">
                  {activeMeetingItems.map((item) => (
                    <label
                      className={`content-timetable-card ${selectedTimetableId === item.id ? "selected" : ""}`}
                      key={item.id}
                    >
                      <input
                        type="radio"
                        name="content-timetable"
                        value={item.id}
                        checked={selectedTimetableId === item.id}
                        onChange={() => selectContentTimetable(item.id)}
                      />
                      <span>{signboardLabel(item.signboardId)}</span>
                      <span>{item.time}分</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="kanban-field"><label>担当者</label><input value={contentDraft.person} onChange={(event) => setContentDraft({ ...contentDraft, person: event.target.value })} /></div>
              <div className="kanban-field"><label>内容</label><textarea value={contentDraft.content} onChange={(event) => setContentDraft({ ...contentDraft, content: event.target.value })} /></div>
              <div className="kanban-field"><label>原稿</label><textarea value={contentDraft.manuscript} onChange={(event) => setContentDraft({ ...contentDraft, manuscript: event.target.value })} /></div>
              <div className="kanban-field"><label>URLリンク</label><input type="url" value={contentDraft.url} onChange={(event) => setContentDraft({ ...contentDraft, url: event.target.value })} /></div>

            </div>
            <footer className="kanban-modal-footer">
              <button className="kanban-btn" type="button" onClick={() => setContentDraftOpen(false)}>キャンセル</button>
              <button className="kanban-btn kanban-btn-green" type="submit" disabled={!selectedTimetableId}>保存</button>
            </footer>
          </form>
        </div>
      )}
    </section>
  );
}
