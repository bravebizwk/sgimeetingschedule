import { useEffect, useState, type DragEvent, type FormEvent } from "react";

type Meeting = {
  id: string;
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

const MEETINGS_KEY = "meeting_schedule_meetings_v1";
const SIGNBOARDS_KEY = "meeting_schedule_signboards_v1";
const TIMETABLE_KEY = "meeting_schedule_timetable_v1";
const MEETING_TITLES_KEY = "meeting_schedule_titles_v1";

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

function formatElapsed(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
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
      totalMinutes: meeting.totalMinutes ?? 0,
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
  const [itemDraftOpen, setItemDraftOpen] = useState(false);
  const [activeMeetingId, setActiveMeetingId] = useState("");
  const [meetingDraft, setMeetingDraft] = useState({ title: meetingTitles[0]?.name ?? "", date: "", time: "09:00", place: "", totalMinutes: 100 });
  const [meetingTitleDraft, setMeetingTitleDraft] = useState("");
  const [signboardDraft, setSignboardDraft] = useState("");
  const [itemDraft, setItemDraft] = useState({ signboardId: signboards[0]?.id ?? "", time: 5 });
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);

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
  useEffect(() => {
    if (activeMeetingId && !meetings.some((meeting) => meeting.id === activeMeetingId)) {
      setActiveMeetingId("");
    }
  }, [meetings, activeMeetingId]);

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

  const addMeetingTitle = (event: FormEvent) => {
    event.preventDefault();
    if (!meetingTitleDraft.trim()) return;
    const title = { id: crypto.randomUUID(), name: meetingTitleDraft.trim() };
    setMeetingTitles((current) => [...current, title]);
    setMeetingDraft((current) => ({ ...current, title: title.name }));
    setMeetingTitleDraft("");
    setMeetingTitleDraftOpen(false);
  };

  const addSignboard = (event: FormEvent) => {
    event.preventDefault();
    if (!signboardDraft.trim()) return;
    const signboard = { id: crypto.randomUUID(), label: signboardDraft.trim(), color: randomSignboardColor() };
    setSignboards((current) => [...current, signboard]);
    setItemDraft((current) => ({ ...current, signboardId: signboard.id }));
    setSignboardDraft("");
    setSignboardDraftOpen(false);
  };

  const addItem = (event: FormEvent) => {
    event.preventDefault();
    if (!activeMeetingId || !itemDraft.signboardId) return;
    const meetingItems = items.filter((item) => item.meetingId === activeMeetingId);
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
  };

  const signboardLabel = (id: string) => signboards.find((signboard) => signboard.id === id)?.label ?? "未設定";
  const signboardColor = (id: string) => signboards.find((signboard) => signboard.id === id)?.color ?? signboardColors[0];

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
      <style>{`
            .kanban-view {
            --black: #000;
            --white: #fff;
            --red: #f00;
            --blue: #00f;
            --yellow: #ffd400;
            --green: #00a651;
            --orange: #ff8000;
            --pink: #ff1493;
            --purple: #8000ff;
            --cyan: #00ffff;
            --lime: #80ff00;

            min-height: 100vh;
            padding: 1.25rem;
            background: #fff;
            color: #000;
            font-family: "Helvetica Neue", Arial, "Hiragino Kaku Gothic ProN", "Yu Gothic", sans-serif;
        }      
        .kanban-view *,.kanban-view *::before,.kanban-view *::after { box-sizing:border-box; border-radius:0!important; }
        .kanban-header { display:flex; align-items:center; justify-content:space-between; gap:1rem; padding:.9rem 1rem; margin-bottom:1rem; border:4px solid var(--black); background:var(--yellow); box-shadow:6px 6px 0 var(--black); flex-wrap:wrap; }
        .kanban-header h2 { margin:0; font-size:1.55rem; font-weight:900; }
        .kanban-header-actions { display:flex; align-items:center; gap:.5rem; flex-wrap:wrap; }
        .meeting-selector { display:flex; align-items:center; gap:.45rem; font-weight:900; }
        .meeting-selector select { min-height:2.5rem; max-width:18rem; padding:.45rem .7rem; border:3px solid var(--black); background:var(--white); color:var(--black); font:inherit; font-size:.86rem; font-weight:900; box-shadow:3px 3px 0 var(--black); }
        .meeting-elapsed { min-width:5.2rem; color:#111; font-size:1.25rem; font-weight:900; white-space:nowrap; }
        .meeting-card-layout { display:grid; grid-template-columns:auto 1fr; gap:.65rem; align-items:start; }
        .meeting-card-layout { cursor:grab; }
        .meeting-card-layout:active { cursor:grabbing; }
        .meeting-card-layout.dragging { opacity:.45; }
        .meeting-card-content { min-width:0; }
        .kanban-btn { min-height:2.5rem; padding:.45rem .9rem; border:3px solid var(--black); background:var(--blue); color:var(--white); font:inherit; font-size:.86rem; font-weight:900; cursor:pointer; box-shadow:3px 3px 0 var(--black); }
        .kanban-btn:hover { transform:translate(-1px,-1px); box-shadow:4px 4px 0 var(--black); }
        .kanban-btn:active { transform:translate(2px,2px); box-shadow:1px 1px 0 var(--black); }
        .kanban-btn-green { background:var(--green); color:var(--white); }
        .kanban-btn-blue { background:var(--blue); color:var(--white); }
        .kanban-btn-red { background:var(--red); color:var(--white); }
        .kanban-btn-orange { background:var(--orange); color:var(--white); }
        .kanban-btn-pink { background:var(--pink); color:var(--white); }
        .kanban-btn-purple { background:var(--purple); color:var(--white); }
        .kanban-btn-cyan { background:var(--cyan); color:var(--black); }
        .kanban-btn-lime { background:var(--lime); color:var(--black); }
        .kanban-board { display:flex; align-items:flex-start; gap:1.1rem; width:100%; padding-bottom:1rem; overflow-x:auto; }
        .kanban-column { display:flex; flex:1 0 19rem; flex-direction:column; max-width:24rem; min-width:19rem; border:4px solid var(--black); background:#fff; box-shadow:6px 6px 0 var(--black); }
        .kanban-column-header { display:grid; grid-template-columns:1fr auto; gap:.5rem; padding:.7rem .85rem; border-bottom:4px solid var(--black); background:#00f; color:#fff; }
        .kanban-column-heading-wrap { display:grid; grid-template-columns:1fr auto; grid-template-rows:auto auto; gap:.15rem .5rem; align-items:center; }
        .kanban-column-title { font-size:1rem; font-weight:900; grid-column:1; grid-row:1; }
        .kanban-column-time { grid-column:2; grid-row:1; font-size:.76rem; font-weight:900; }
        .kanban-column-date { grid-column:1 / 3; grid-row:2; font-size:.76rem; font-weight:700; }
        .kanban-count { min-width:1.7rem; padding:.15rem .4rem; border:2px solid var(--black); color:#fff; background:var(--blue); font-size:.75rem; font-weight:900; text-align:center; }
        .kanban-inline-add { height:1.9rem; border:2px solid var(--black); background:var(--blue); color:var(--white); font-size:.78rem; font-weight:900; cursor:pointer; padding:0 .55rem; }
        .kanban-card-list { display:flex; min-height:11rem; flex-direction:column; gap:.75rem; padding:.75rem; background:#f9f9f9; }
        .kanban-card { display:block; width:100%; padding:.8rem; border:3px solid var(--black); border-left:10px solid var(--green); background:#fff; color:#000; text-align:left; box-shadow:4px 4px 0 var(--black); }
        .kanban-card-top { display:flex; justify-content:space-between; gap:.35rem; margin-bottom:.35rem; font-size:1.25rem; font-weight:900; }
        .kanban-card-top span { font-size:1.25rem; }
        .kanban-card-title { margin:0 0 .35rem; font-size:.96rem; font-weight:900; }
        .kanban-card-meta { display:flex; flex-wrap:wrap; gap:.3rem; }
        .kanban-meta-badge { padding:.15rem .4rem; border:2px solid var(--black); background:#fff; font-size:.7rem; font-weight:800; }
        .kanban-modal-overlay { position:fixed; z-index:100; inset:0; display:flex; align-items:center; justify-content:center; padding:1rem; background:rgba(0,0,0,.65); }
        .kanban-modal { width:min(38rem,100%); max-height:92vh; overflow-y:auto; border:4px solid var(--black); background:#fff; box-shadow:10px 10px 0 var(--black); }
        .kanban-modal-header,.kanban-modal-footer { display:flex; align-items:center; justify-content:space-between; gap:.75rem; padding:.9rem 1.1rem; background:var(--yellow); }
        .kanban-modal-header { border-bottom:4px solid var(--black); }
        .kanban-modal-header h3 { margin:0; font-size:1.05rem; font-weight:900; }
        .kanban-modal-footer { border-top:4px solid var(--black); background:#f4f4f4; }
        .kanban-modal-body { display:grid; gap:.8rem; padding:1.1rem; }
        .kanban-field { display:grid; gap:.3rem; }
        .kanban-field label { font-size:.8rem; font-weight:900; }
        .kanban-field input,.kanban-field select { width:100%; min-height:2.35rem; padding:.45rem .6rem; border:3px solid var(--black); background:#fff; color:#000; font:inherit; font-size:.88rem; font-weight:600; }
        .kanban-form-grid { display:grid; grid-template-columns:1fr 1fr; gap:.75rem; }
        @media(max-width:520px){ .kanban-header{align-items:flex-start;flex-direction:column}.kanban-column{flex-basis:min(88vw,22rem)}.kanban-form-grid{grid-template-columns:1fr} }
      `}</style>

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
          <button className="kanban-btn kanban-btn-cyan" type="button" onClick={() => setMeetingDraftOpen(true)}>会議タイトルを追加</button>
          <button className="kanban-btn kanban-btn-pink" type="button" onClick={() => setMeetingTitleDraftOpen(true)}>会議名DB追加</button>
          <button className="kanban-btn kanban-btn-lime" type="button" onClick={() => setSignboardDraftOpen(true)}>看板を追加</button>
          <button className="kanban-btn kanban-btn-purple" type="button" onClick={downloadCsv}>CSV DL</button>
        </div>
      </header>

      <main className="kanban-board">
        {meetings.filter((meeting) => meeting.id === activeMeetingId).map((meeting) => {
          const meetingItems = items
            .filter((item) => item.meetingId === meeting.id)
            .sort((a, b) => a.sortOrder - b.sortOrder);
          const total = meetingItems.reduce((sum, item) => sum + item.time, 0);
          return (
            <section className="kanban-column" key={meeting.id}>
              <header className="kanban-column-header">
                <div className="kanban-column-heading-wrap">
                  <span className="kanban-column-title">{meeting.title}</span>
                  <span className="kanban-column-time">{formatClock(meeting.time)} / 合計{meeting.totalMinutes}分</span>
                  <span className="kanban-column-date">{meeting.date} / {meeting.place} / 残り時間 {formatElapsed(total)}（予定合計）</span>
                </div>
                <div>
                  <button
                    className="kanban-inline-add"
                    type="button"
                    onClick={() => {
                      setActiveMeetingId(meeting.id);
                      setItemDraftOpen(true);
                    }}
                  >
                    + 項目を追加
                  </button>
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
                        <div className="kanban-card-top">
                          <span>{signboardLabel(item.signboardId)}</span>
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

      {meetingDraftOpen && (
        <div className="kanban-modal-overlay" role="presentation" onMouseDown={() => setMeetingDraftOpen(false)}>
          <form className="kanban-modal" onSubmit={addMeeting} onMouseDown={(event) => event.stopPropagation()}>
            <header className="kanban-modal-header"><h3>会議タイトルを追加</h3></header>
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
              <div className="kanban-field"><label>会議合計時間（分）</label><input type="number" min="0" step="1" value={meetingDraft.totalMinutes} onChange={(event) => setMeetingDraft({ ...meetingDraft, totalMinutes: Number(event.target.value) })} /></div>
              <div className="kanban-field"><label>開催場所</label><input value={meetingDraft.place} onChange={(event) => setMeetingDraft({ ...meetingDraft, place: event.target.value })} /></div>
            </div>
            <footer className="kanban-modal-footer">
              <button className="kanban-btn" type="button" onClick={() => setMeetingDraftOpen(false)}>キャンセル</button>
              <button className="kanban-btn kanban-btn-green" type="submit">保存</button>
            </footer>
          </form>
        </div>
      )}

      {meetingTitleDraftOpen && (
        <div className="kanban-modal-overlay" role="presentation" onMouseDown={() => setMeetingTitleDraftOpen(false)}>
          <form className="kanban-modal" onSubmit={addMeetingTitle} onMouseDown={(event) => event.stopPropagation()}>
            <header className="kanban-modal-header"><h3>会議名DB追加</h3></header>
            <div className="kanban-modal-body">
              <div className="kanban-field"><label>会議名</label><input required value={meetingTitleDraft} onChange={(event) => setMeetingTitleDraft(event.target.value)} /></div>
            </div>
            <footer className="kanban-modal-footer">
              <button className="kanban-btn" type="button" onClick={() => setMeetingTitleDraftOpen(false)}>キャンセル</button>
              <button className="kanban-btn kanban-btn-green" type="submit">保存</button>
            </footer>
          </form>
        </div>
      )}

      {signboardDraftOpen && (
        <div className="kanban-modal-overlay" role="presentation" onMouseDown={() => setSignboardDraftOpen(false)}>
          <form className="kanban-modal" onSubmit={addSignboard} onMouseDown={(event) => event.stopPropagation()}>
            <header className="kanban-modal-header"><h3>看板を追加</h3></header>
            <div className="kanban-modal-body">
              <div className="kanban-field"><label>看板・項目名</label><input required value={signboardDraft} onChange={(event) => setSignboardDraft(event.target.value)} /></div>
            </div>
            <footer className="kanban-modal-footer">
              <button className="kanban-btn" type="button" onClick={() => setSignboardDraftOpen(false)}>キャンセル</button>
              <button className="kanban-btn kanban-btn-green" type="submit">保存</button>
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
            </div>
            <footer className="kanban-modal-footer">
              <button className="kanban-btn" type="button" onClick={() => setItemDraftOpen(false)}>キャンセル</button>
              <button className="kanban-btn kanban-btn-green" type="submit">追加</button>
            </footer>
          </form>
        </div>
      )}
    </section>
  );
}
