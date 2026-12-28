import {
    useCallback,
    useEffect,
    useRef,
    useState,
    type ChangeEvent,
    type DragEvent,
    type FormEvent,
} from "react";

export type TripItemType = "spot" | "meal" | "stay" | "move";
export type TripCurrencyCode = "JPY" | "HKD";

export interface TripItineraryCard {
    id: string;
    dayNumber: number;
    timeSlot: number | null;
    itemType: TripItemType;
    borderColor?: string;
    destination: string;
    transport: string;
    cost: number;
    currency: TripCurrencyCode;
    referenceUrl: string;
    bookingRef: string;
    title: string;
    desc: string;
    assignees: string[];
    due: string;
    sortOrder?: number;
}

export interface TripKanbanColumn {
    id: string;
    dayNumber: number;
    title: string;
    color: string;
    sortOrder?: number;
    cards: TripItineraryCard[];
}

export interface TripExportPayload {
    version: 1;
    boardTitle: string;
    baseDate: string;
    exportedAt: string;
    columns: TripKanbanColumn[];
}

interface TripCardDraft {
    dayNumber: string;
    timeSlot: string;
    itemType: TripItemType;
    borderColor: string;
    destination: string;
    transport: string;
    cost: string;
    currency: TripCurrencyCode;
    referenceUrl: string;
    bookingRef: string;
    title: string;
    desc: string;
    assignees: string;
    due: string;
    col: string;
}

interface TripCardEditorState {
    card: TripItineraryCard;
    isNew: boolean;
}

const DEFAULT_BASE_DATE = "2026-11-08";
const STORAGE_KEY = "trip_kanban_primary_v1";

const ITEM_TYPE_OPTIONS: {
    value: TripItemType;
    label: string;
    badge: string;
    defaultColor: string;
}[] = [
        { value: "spot", label: "場所", badge: "📍 場所", defaultColor: "#00A651" },
        { value: "meal", label: "食事", badge: "🍽️ 食事", defaultColor: "#FF0000" },
        { value: "stay", label: "宿泊", badge: "🏨 宿泊", defaultColor: "#FFD400" },
        { value: "move", label: "移動", badge: "🚃 移動", defaultColor: "#0000FF" },
    ];

const BORDER_COLOR_PRESETS: { label: string; color: string }[] = [
    { label: "レッド（食事）", color: "#FF0000" },
    { label: "ブルー（移動）", color: "#0000FF" },
    { label: "グリーン（場所）", color: "#00A651" },
    { label: "イエロー（宿泊）", color: "#FFD400" },
    { label: "マゼンタ", color: "#FF00AA" },
    { label: "ブラック", color: "#000000" },
];

const DEFAULT_COLUMNS: TripKanbanColumn[] = [
    {
        id: "day-1",
        dayNumber: 1,
        title: "1日目",
        color: "#FF0000",
        sortOrder: 0,
        cards: [
            {
                id: "sample-1",
                dayNumber: 1,
                timeSlot: 550,
                itemType: "spot",
                borderColor: "#00A651",
                destination: "下瀬美術館",
                transport: "バス・徒歩",
                cost: 2000,
                currency: "JPY",
                referenceUrl: "https://simose-museum.jp/",
                bookingRef: "9:30-17:00",
                title: "09:10 到着｜下瀬美術館",
                desc: "サンプルデータ。JSONアップロードで上書きできます。",
                assignees: ["西村"],
                due: "",
                sortOrder: 0,
            },
        ],
    },
    {
        id: "day-2",
        dayNumber: 2,
        title: "2日目",
        color: "#0000FF",
        sortOrder: 1,
        cards: [],
    },
    {
        id: "day-3",
        dayNumber: 3,
        title: "3日目",
        color: "#00A651",
        sortOrder: 2,
        cards: [],
    },
];

function isItemType(value: string): value is TripItemType {
    return value === "spot" || value === "meal" || value === "stay" || value === "move";
}

function parseTimeSlotMinutes(value: unknown): number | null {
    if (typeof value === "number") {
        return Number.isInteger(value) && value >= 0 && value < 1440 ? value : null;
    }
    const match = /^(\d{1,2}):(\d{2})/.exec(String(value ?? "").trim());
    if (!match) return null;
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (hours > 23 || minutes > 59) return null;
    return hours * 60 + minutes;
}

function formatTimeSlot(minutes: number | null): string {
    if (minutes === null || !Number.isInteger(minutes) || minutes < 0 || minutes >= 1440) {
        return "";
    }
    const hours = Math.floor(minutes / 60);
    const remainder = minutes % 60;
    return `${String(hours).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
}

function getDefaultColorForType(itemType: TripItemType): string {
    return ITEM_TYPE_OPTIONS.find((opt) => opt.value === itemType)?.defaultColor ?? "#00A651";
}

function getTypeInfo(itemType: TripItemType) {
    return ITEM_TYPE_OPTIONS.find((opt) => opt.value === itemType) ?? ITEM_TYPE_OPTIONS[0];
}

function isValidHexColor(color: string): boolean {
    return /^#[0-9a-fA-F]{6}$/.test(color.trim());
}

function resolveCardBorderColor(card: TripItineraryCard): string {
    if (card.borderColor && isValidHexColor(card.borderColor)) {
        return card.borderColor.trim();
    }
    return getDefaultColorForType(card.itemType);
}

function formatMoney(amount: number, currency: TripCurrencyCode): string {
    const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
    return currency === "HKD"
        ? `HK$${safe.toLocaleString("en-US")}`
        : `¥${safe.toLocaleString("ja-JP")}`;
}

function computeDateForDay(baseDateStr: string, dayNumber: number): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(baseDateStr.trim());
    if (!match) return `${dayNumber}日目`;
    const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    if (Number.isNaN(dt.getTime())) return `${dayNumber}日目`;
    dt.setUTCDate(dt.getUTCDate() + Math.max(0, (Number(dayNumber) || 1) - 1));
    const weekdays = ["日", "月", "火", "水", "木", "金", "土"];
    return `${dt.getUTCFullYear()}/${String(dt.getUTCMonth() + 1).padStart(2, "0")}/${String(
        dt.getUTCDate()
    ).padStart(2, "0")} (${weekdays[dt.getUTCDay()] ?? ""})`;
}

function normalizeDayColumns(rawCols: TripKanbanColumn[]): TripKanbanColumn[] {
    if (!Array.isArray(rawCols) || rawCols.length === 0) return [];
    return rawCols.map((col, idx) => {
        const inferredDay =
            typeof col.dayNumber === "number" && col.dayNumber > 0 ? col.dayNumber : idx + 1;
        const cardsWithDay = (Array.isArray(col.cards) ? col.cards : [])
            .map((card, cardIdx) => {
                const normalizedType: TripItemType = isItemType(String(card.itemType ?? ""))
                    ? (card.itemType as TripItemType)
                    : "spot";
                return {
                    ...card,
                    id: String(card.id || `trip-${Date.now()}-${cardIdx}`),
                    dayNumber:
                        typeof card.dayNumber === "number" && card.dayNumber > 0
                            ? card.dayNumber
                            : inferredDay,
                    itemType: normalizedType,
                    borderColor: resolveCardBorderColor({ ...card, itemType: normalizedType }),
                    assignees: Array.isArray(card.assignees)
                        ? card.assignees.map((a) => String(a).trim()).filter(Boolean)
                        : [],
                    currency: card.currency === "HKD" ? ("HKD" as const) : ("JPY" as const),
                    cost: typeof card.cost === "number" && Number.isFinite(card.cost) ? card.cost : 0,
                    destination: String(card.destination ?? ""),
                    transport: String(card.transport ?? ""),
                    timeSlot: parseTimeSlotMinutes(card.timeSlot),
                    referenceUrl: String(card.referenceUrl ?? ""),
                    bookingRef: String(card.bookingRef ?? ""),
                    title: String(card.title ?? ""),
                    desc: String(card.desc ?? ""),
                    due: String(card.due ?? ""),
                    sortOrder: card.sortOrder ?? cardIdx,
                };
            })
            .sort((a, b) => {
                const td =
                    (a.timeSlot ?? Number.POSITIVE_INFINITY) -
                    (b.timeSlot ?? Number.POSITIVE_INFINITY);
                return td !== 0 ? td : (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
            });

        const fallbackColors = ["#FF0000", "#0000FF", "#00A651", "#FFD400"];
        return {
            ...col,
            id: String(col.id || `day-${inferredDay}`),
            dayNumber: inferredDay,
            title: String(col.title || `${inferredDay}日目`),
            color: col.color && isValidHexColor(col.color) ? col.color : fallbackColors[idx % fallbackColors.length],
            sortOrder: col.sortOrder ?? idx,
            cards: cardsWithDay,
        };
    });
}

function loadSavedState(): { columns: TripKanbanColumn[]; baseDate: string; boardTitle: string } {
    try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) {
            return {
                columns: DEFAULT_COLUMNS,
                baseDate: DEFAULT_BASE_DATE,
                boardTitle: "TRIP KANBAN",
            };
        }
        const parsed = JSON.parse(raw) as Partial<TripExportPayload>;
        const cols = Array.isArray(parsed.columns) && parsed.columns.length > 0
            ? normalizeDayColumns(parsed.columns)
            : DEFAULT_COLUMNS;
        return {
            columns: cols,
            baseDate: typeof parsed.baseDate === "string" && parsed.baseDate.trim()
                ? parsed.baseDate.trim()
                : DEFAULT_BASE_DATE,
            boardTitle: typeof parsed.boardTitle === "string" && parsed.boardTitle.trim()
                ? parsed.boardTitle.trim()
                : "TRIP KANBAN",
        };
    } catch {
        return {
            columns: DEFAULT_COLUMNS,
            baseDate: DEFAULT_BASE_DATE,
            boardTitle: "TRIP KANBAN",
        };
    }
}

export default function TripKanbanBoard() {
    const initial = loadSavedState();
    const [boardTitle, setBoardTitle] = useState<string>(initial.boardTitle);
    const [baseDate, setBaseDate] = useState<string>(initial.baseDate);
    const [columns, setColumns] = useState<TripKanbanColumn[]>(initial.columns);
    const [selectedDayFilter, setSelectedDayFilter] = useState<string>("all");
    const [draggedCard, setDraggedCard] = useState<{
        card: TripItineraryCard;
        sourceColId: string;
    } | null>(null);
    const [draggedColumnIndex, setDraggedColumnIndex] = useState<number | null>(null);
    const [editor, setEditor] = useState<TripCardEditorState | null>(null);
    const [draft, setDraft] = useState<TripCardDraft>({
        dayNumber: "1",
        timeSlot: "",
        itemType: "spot",
        borderColor: "#00A651",
        destination: "",
        transport: "",
        cost: "0",
        currency: "JPY",
        referenceUrl: "",
        bookingRef: "",
        title: "",
        desc: "",
        assignees: "",
        due: "",
        col: "day-1",
    });
    const [toast, setToast] = useState("");
    const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
        try {
            const payload: TripExportPayload = {
                version: 1,
                boardTitle,
                baseDate,
                exportedAt: new Date().toISOString(),
                columns,
            };
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
        } catch {
            // ignore quota errors
        }
    }, [boardTitle, baseDate, columns]);

    useEffect(
        () => () => {
            if (toastTimer.current) clearTimeout(toastTimer.current);
        },
        []
    );

    const notify = useCallback((message: string) => {
        setToast(message);
        if (toastTimer.current) clearTimeout(toastTimer.current);
        toastTimer.current = setTimeout(() => setToast(""), 3500);
    }, []);

    // JSONダウンロード
    const handleExportJson = () => {
        const payload: TripExportPayload = {
            version: 1,
            boardTitle,
            baseDate,
            exportedAt: new Date().toISOString(),
            columns: normalizeDayColumns(columns),
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], {
            type: "application/json;charset=utf-8",
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `trip-kanban-${baseDate || "data"}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        notify(`JSONファイルをダウンロードしました (${a.download})`);
    };

    // JSONアップロード
    const handleImportJson = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;

        try {
            const text = await file.text();
            const parsed = JSON.parse(text) as unknown;

            let nextCols: TripKanbanColumn[] = [];
            let nextBaseDate = baseDate;
            let nextTitle = boardTitle;

            if (Array.isArray(parsed)) {
                nextCols = normalizeDayColumns(parsed as TripKanbanColumn[]);
            } else if (parsed && typeof parsed === "object") {
                const obj = parsed as Partial<TripExportPayload>;
                if (!Array.isArray(obj.columns)) {
                    throw new Error("JSONに columns 配列が含まれていません。");
                }
                nextCols = normalizeDayColumns(obj.columns);
                if (typeof obj.baseDate === "string" && obj.baseDate.trim()) {
                    nextBaseDate = obj.baseDate.trim();
                }
                if (typeof obj.boardTitle === "string" && obj.boardTitle.trim()) {
                    nextTitle = obj.boardTitle.trim();
                }
            } else {
                throw new Error("JSON形式が正しくありません。");
            }

            if (nextCols.length === 0) {
                throw new Error("カラムが0件のため読み込めません。");
            }

            setColumns(nextCols);
            setBaseDate(nextBaseDate);
            setBoardTitle(nextTitle);
            setSelectedDayFilter("all");
            const totalCards = nextCols.reduce((sum, c) => sum + c.cards.length, 0);
            notify(`JSON読込完了: ${nextCols.length}カラム / ${totalCards}件`);
        } catch (err) {
            notify(err instanceof Error ? `読込失敗: ${err.message}` : "JSON読込に失敗しました");
        }
    };

    const handleResetSample = () => {
        setColumns(DEFAULT_COLUMNS);
        setBaseDate(DEFAULT_BASE_DATE);
        setBoardTitle("TRIP KANBAN");
        setSelectedDayFilter("all");
        notify("初期サンプルデータにリセットしました");
    };

    const handleAddDayColumn = () => {
        const maxDay = columns.reduce((max, col) => Math.max(max, col.dayNumber || 1), 0);
        const nextDay = maxDay + 1;
        const palette = ["#FF0000", "#0000FF", "#00A651", "#FFD400"];
        const newCol: TripKanbanColumn = {
            id: `day-${nextDay}-${Date.now()}`,
            dayNumber: nextDay,
            title: `${nextDay}日目`,
            color: palette[(nextDay - 1) % palette.length],
            sortOrder: columns.length,
            cards: [],
        };
        setColumns((prev) => [...prev, newCol]);
        notify(`${nextDay}日目カラムを追加しました`);
    };

    const openCardEditor = (
        card: TripItineraryCard | null,
        defaultColId = columns[0]?.id ?? "day-1"
    ) => {
        const targetCol =
            card === null
                ? columns.find((c) => c.id === defaultColId) ?? columns[0]
                : columns.find((column) => column.cards.some((item) => item.id === card.id)) ??
                columns[0];

        const resolvedColId = targetCol?.id ?? defaultColId;
        const resolvedDayNum = card?.dayNumber ?? targetCol?.dayNumber ?? 1;
        const resolvedType: TripItemType = card?.itemType ?? "spot";
        const resolvedColor = card
            ? resolveCardBorderColor(card)
            : getDefaultColorForType(resolvedType);

        const initialCard: TripItineraryCard =
            card ?? {
                id: `trip-${Date.now()}`,
                dayNumber: resolvedDayNum,
                timeSlot: null,
                itemType: resolvedType,
                borderColor: resolvedColor,
                destination: "",
                transport: "",
                cost: 0,
                currency: "JPY",
                referenceUrl: "",
                bookingRef: "",
                title: "",
                desc: "",
                assignees: [],
                due: "",
            };

        setDraft({
            dayNumber: String(initialCard.dayNumber ?? resolvedDayNum),
            timeSlot: formatTimeSlot(initialCard.timeSlot),
            itemType: resolvedType,
            borderColor: resolvedColor,
            destination: initialCard.destination ?? "",
            transport: initialCard.transport ?? "",
            cost: String(initialCard.cost ?? 0),
            currency: initialCard.currency ?? "JPY",
            referenceUrl: initialCard.referenceUrl ?? "",
            bookingRef: initialCard.bookingRef ?? "",
            title: initialCard.title,
            desc: initialCard.desc,
            assignees: initialCard.assignees.join(", "),
            due: initialCard.due,
            col: resolvedColId,
        });
        setEditor({ card: initialCard, isNew: card === null });
    };

    const handleCardDragStart = (
        event: DragEvent<HTMLElement>,
        card: TripItineraryCard,
        sourceColId: string
    ) => {
        event.stopPropagation();
        setDraggedCard({ card, sourceColId });
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", card.id);
    };

    const handleCardDrop = (event: DragEvent<HTMLElement>, targetColId: string) => {
        event.preventDefault();
        event.stopPropagation();
        if (!draggedCard) return;

        const { card, sourceColId } = draggedCard;
        setDraggedCard(null);
        if (sourceColId === targetColId) return;

        const targetColumn = columns.find((col) => col.id === targetColId);
        const movedCard: TripItineraryCard = {
            ...card,
            dayNumber: targetColumn?.dayNumber ?? card.dayNumber,
        };

        setColumns((prev) =>
            normalizeDayColumns(
                prev.map((col) => {
                    if (col.id === sourceColId) {
                        return { ...col, cards: col.cards.filter((c) => c.id !== card.id) };
                    }
                    if (col.id === targetColId) {
                        return { ...col, cards: [...col.cards, movedCard] };
                    }
                    return col;
                })
            )
        );
        notify(`「${card.title}」を ${targetColumn?.title ?? targetColId} に移動しました`);
    };

    const handleColumnDrop = (event: DragEvent<HTMLElement>, targetIndex: number) => {
        event.preventDefault();
        if (draggedColumnIndex === null || draggedColumnIndex === targetIndex) {
            setDraggedColumnIndex(null);
            return;
        }
        const fromIndex = draggedColumnIndex;
        setDraggedColumnIndex(null);

        setColumns((prev) => {
            const reordered = [...prev];
            const [moved] = reordered.splice(fromIndex, 1);
            reordered.splice(targetIndex, 0, moved);
            return reordered.map((col, idx) => ({ ...col, sortOrder: idx }));
        });
        notify("カラム順序を更新しました");
    };

    const handleSave = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!editor) return;

        const destination = draft.destination.trim();
        const title = draft.title.trim() || destination;
        if (!title) return;

        const targetColumn = columns.find((c) => c.id === draft.col);
        const parsedDay =
            parseInt(draft.dayNumber, 10) > 0
                ? parseInt(draft.dayNumber, 10)
                : targetColumn?.dayNumber ?? 1;

        const updatedCard: TripItineraryCard = {
            id: editor.card.id,
            dayNumber: parsedDay,
            timeSlot: parseTimeSlotMinutes(draft.timeSlot),
            itemType: draft.itemType,
            borderColor: isValidHexColor(draft.borderColor)
                ? draft.borderColor.trim()
                : getDefaultColorForType(draft.itemType),
            destination,
            transport: draft.transport.trim(),
            cost: Math.max(0, Number(draft.cost) || 0),
            currency: draft.currency,
            referenceUrl: draft.referenceUrl.trim(),
            bookingRef: draft.bookingRef.trim(),
            title,
            desc: draft.desc.trim(),
            assignees: draft.assignees
                .split(",")
                .map((a) => a.trim())
                .filter(Boolean),
            due: draft.due.trim(),
        };

        setColumns((prev) =>
            normalizeDayColumns(
                prev.map((col) => {
                    const rest = col.cards.filter((c) => c.id !== updatedCard.id);
                    return col.id === draft.col ? { ...col, cards: [...rest, updatedCard] } : { ...col, cards: rest };
                })
            )
        );
        notify(editor.isNew ? `「${title}」を作成しました` : `「${title}」を更新しました`);
        setEditor(null);
    };

    const handleDelete = () => {
        if (!editor || editor.isNew) return;
        const targetId = editor.card.id;
        const targetTitle = editor.card.title;
        setColumns((prev) =>
            prev.map((col) => ({
                ...col,
                cards: col.cards.filter((c) => c.id !== targetId),
            }))
        );
        notify(`「${targetTitle}」を削除しました`);
        setEditor(null);
    };

    useEffect(() => {
        if (!editor) return;
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") setEditor(null);
        };
        document.addEventListener("keydown", handleKeyDown);
        return () => document.removeEventListener("keydown", handleKeyDown);
    }, [editor]);

    const availableDays = Array.from(
        new Set(columns.map((col) => Number(col.dayNumber) || 1))
    ).sort((a, b) => a - b);

    return (
        <section className="kanban-view">
            <style>{`
        .kanban-view {
          --black: #000000;
          --white: #FFFFFF;
          --red: #FF0000;
          --blue: #0000FF;
          --yellow: #FFD400;
          --green: #00A651;
          --orange: #FF8000;
          --pink: #FF1493;
          --purple: #8000FF;
          --cyan: #00FFFF;
          --lime: #80FF00;
          min-height: 100vh;
          padding: 1.25rem;
          background: #FFFFFF;
          color: #000000;
          font-family: "Helvetica Neue", Arial, "Hiragino Kaku Gothic ProN", "Yu Gothic", sans-serif;
        }
        .kanban-view *,
        .kanban-view *::before,
        .kanban-view *::after {
          box-sizing: border-box;
          border-radius: 0 !important;
        }
        .kanban-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 1rem;
          padding: 0.9rem 1rem;
          margin-bottom: 1rem;
          border: 4px solid var(--black);
          background: var(--yellow);
          box-shadow: 6px 6px 0 var(--black);
          flex-wrap: wrap;
        }
        .kanban-header h2 {
          margin: 0;
          font-size: 1.55rem;
          font-weight: 900;
          letter-spacing: 0.04em;
        }
        .kanban-header-actions {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          flex-wrap: wrap;
        }
        .kanban-base-date-bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.75rem;
          flex-wrap: wrap;
          margin-bottom: 1rem;
          padding: 0.75rem 1rem;
          border: 3px solid var(--black);
          background: #F4F4F4;
        }
        .kanban-base-date-control {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          flex-wrap: wrap;
        }
        .kanban-base-date-label {
          font-size: 0.88rem;
          font-weight: 900;
        }
        .kanban-date-input,
        .kanban-day-select {
          min-height: 2.4rem;
          padding: 0.35rem 0.65rem;
          border: 3px solid var(--black);
          background: var(--white);
          color: var(--black);
          font: inherit;
          font-size: 0.88rem;
          font-weight: 700;
        }
        .kanban-base-date-preview {
          font-size: 0.82rem;
          font-weight: 700;
        }
        .kanban-btn {
          min-height: 2.5rem;
          padding: 0.45rem 0.9rem;
          border: 3px solid var(--black);
          background: var(--white);
          color: var(--black);
          font: inherit;
          font-size: 0.86rem;
          font-weight: 900;
          cursor: pointer;
          box-shadow: 3px 3px 0 var(--black);
        }
        .kanban-btn:hover { transform: translate(-1px, -1px); box-shadow: 4px 4px 0 var(--black); }
        .kanban-btn:active { transform: translate(2px, 2px); box-shadow: 1px 1px 0 var(--black); }
        .kanban-btn-green { background: var(--green); color: var(--white); }
        .kanban-btn-blue { background: var(--blue); color: var(--white); }
        .kanban-btn-red { background: var(--red); color: var(--white); }
        .kanban-btn-black { background: var(--black); color: var(--white); }
        .kanban-board {
          display: flex;
          align-items: flex-start;
          gap: 1.1rem;
          width: 100%;
          padding-bottom: 1rem;
          overflow-x: auto;
        }
        .kanban-column {
          display: flex;
          flex: 1 0 19rem;
          flex-direction: column;
          max-width: 24rem;
          min-width: 19rem;
          border: 4px solid var(--black);
          background: #FFFFFF;
          box-shadow: 6px 6px 0 var(--black);
        }
        .kanban-column-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.5rem;
          padding: 0.7rem 0.85rem;
          border-bottom: 4px solid var(--black);
          background: var(--white);
        }
        .kanban-column-heading-wrap {
          display: flex;
          flex-direction: column;
          gap: 0.1rem;
        }
        .kanban-column-title { font-size: 1rem; font-weight: 900; }
        .kanban-column-date { font-size: 0.76rem; font-weight: 700; }
        .kanban-column-actions { display: flex; align-items: center; gap: 0.4rem; }
        .kanban-count {
          min-width: 1.7rem;
          padding: 0.15rem 0.4rem;
          border: 2px solid var(--black);
          color: var(--white);
          font-size: 0.75rem;
          font-weight: 900;
          text-align: center;
        }
        .kanban-inline-add {
          width: 1.9rem;
          height: 1.9rem;
          border: 2px solid var(--black);
          background: var(--yellow);
          color: var(--black);
          font-size: 1.2rem;
          font-weight: 900;
          line-height: 1;
          cursor: pointer;
        }
        .kanban-card-list {
          display: flex;
          min-height: 11rem;
          flex-direction: column;
          gap: 0.75rem;
          padding: 0.75rem;
          background: #F9F9F9;
        }
        .kanban-card {
          display: block;
          width: 100%;
          padding: 0.8rem;
          border: 3px solid var(--black);
          border-left-width: 10px;
          border-left-style: solid;
          background: var(--white);
          color: var(--black);
          text-align: left;
          cursor: pointer;
          box-shadow: 4px 4px 0 var(--black);
        }
        .kanban-card:hover { background: #FFFBE0; }
        .kanban-card-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.35rem;
          margin-bottom: 0.35rem;
          font-size: 0.74rem;
          font-weight: 900;
        }
        .kanban-card-title { margin: 0 0 0.35rem; font-size: 0.96rem; font-weight: 900; }
        .kanban-card-route { margin: 0 0 0.35rem; font-size: 0.8rem; font-weight: 700; }
        .kanban-card-description { margin: 0 0 0.55rem; font-size: 0.78rem; line-height: 1.45; }
        .kanban-card-meta { display: flex; flex-wrap: wrap; gap: 0.3rem; }
        .kanban-meta-badge {
          padding: 0.15rem 0.4rem;
          border: 2px solid var(--black);
          background: var(--white);
          font-size: 0.7rem;
          font-weight: 800;
        }
        .kanban-modal-overlay {
          position: fixed;
          z-index: 100;
          inset: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 1rem;
          background: rgba(0, 0, 0, 0.65);
        }
        .kanban-modal {
          width: min(38rem, 100%);
          max-height: min(92vh, 56rem);
          overflow-y: auto;
          border: 4px solid var(--black);
          background: var(--white);
          box-shadow: 10px 10px 0 var(--black);
        }
        .kanban-modal-header,
        .kanban-modal-footer {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.75rem;
          padding: 0.9rem 1.1rem;
          background: var(--yellow);
        }
        .kanban-modal-header { border-bottom: 4px solid var(--black); }
        .kanban-modal-header h3 { margin: 0; font-size: 1.05rem; font-weight: 900; }
        .kanban-modal-footer { border-top: 4px solid var(--black); background: #F4F4F4; }
        .kanban-modal-body { display: grid; gap: 0.8rem; padding: 1.1rem; }
        .kanban-field { display: grid; gap: 0.3rem; }
        .kanban-field label { font-size: 0.8rem; font-weight: 900; }
        .kanban-field input,
        .kanban-field textarea,
        .kanban-field select {
          width: 100%;
          min-height: 2.35rem;
          padding: 0.45rem 0.6rem;
          border: 3px solid var(--black);
          background: var(--white);
          color: var(--black);
          font: inherit;
          font-size: 0.88rem;
          font-weight: 600;
        }
        .kanban-form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; }
        .kanban-color-row { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
        .kanban-color-picker { width: 3.2rem; padding: 0.1rem; cursor: pointer; }
        .kanban-color-presets { display: flex; align-items: center; gap: 0.35rem; flex-wrap: wrap; }
        .kanban-color-swatch {
          width: 1.6rem;
          height: 1.6rem;
          padding: 0;
          border: 2px solid var(--black);
          cursor: pointer;
        }
        .kanban-color-swatch-active { outline: 3px solid var(--black); outline-offset: 2px; }
        .kanban-modal-footer-actions { display: flex; gap: 0.5rem; }
        .kanban-toast {
          position: fixed;
          z-index: 101;
          right: 1.25rem;
          bottom: 1.25rem;
          max-width: min(28rem, calc(100vw - 2.5rem));
          padding: 0.8rem 1rem;
          border: 4px solid var(--black);
          background: var(--yellow);
          color: var(--black);
          font-size: 0.88rem;
          font-weight: 900;
          box-shadow: 5px 5px 0 var(--black);
        }
        @media (max-width: 520px) {
          .kanban-header { align-items: flex-start; flex-direction: column; }
          .kanban-column { flex-basis: min(88vw, 22rem); }
          .kanban-form-grid { grid-template-columns: 1fr; }
        }
      `}</style>

            <header className="kanban-header">
                <h2>{boardTitle}</h2>
                <div className="kanban-header-actions">
                    <select
                        aria-label="日数フィルター"
                        className="kanban-day-select"
                        value={selectedDayFilter}
                        onChange={(e) => setSelectedDayFilter(e.target.value)}
                    >
                        <option value="all">すべての日程</option>
                        {availableDays.map((day) => (
                            <option key={day} value={String(day)}>
                                {day}日目 ({computeDateForDay(baseDate, day)})
                            </option>
                        ))}
                    </select>

                    <button type="button" className="kanban-btn kanban-btn-blue" onClick={handleExportJson}>
                        JSON DL
                    </button>

                    <button
                        type="button"
                        className="kanban-btn kanban-btn-black"
                        onClick={() => fileInputRef.current?.click()}
                    >
                        JSON UP
                    </button>
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept="application/json,.json"
                        style={{ display: "none" }}
                        onChange={(e) => void handleImportJson(e)}
                    />

                    <button type="button" className="kanban-btn" onClick={handleAddDayColumn}>
                        + 日程追加
                    </button>
                    <button type="button" className="kanban-btn" onClick={handleResetSample}>
                        初期化
                    </button>
                    <button
                        type="button"
                        className="kanban-btn kanban-btn-green"
                        onClick={() => openCardEditor(null, columns[0]?.id ?? "day-1")}
                        disabled={columns.length === 0}
                    >
                        + 新規カード
                    </button>
                </div>
            </header>

            <div className="kanban-base-date-bar" aria-label="基準日設定">
                <div className="kanban-base-date-control">
                    <label htmlFor="trip-base-date" className="kanban-base-date-label">
                        基準日（1日目）:
                    </label>
                    <input
                        id="trip-base-date"
                        type="date"
                        className="kanban-date-input"
                        value={baseDate}
                        onChange={(e) => setBaseDate(e.target.value)}
                    />
                </div>
                <div className="kanban-base-date-preview">
                    {availableDays.map((d) => `${d}日目: ${computeDateForDay(baseDate, d)}`).join(" / ")}
                </div>
            </div>

            <div className="kanban-board" aria-label="旅行日程カンバンボード">
                {columns
                    .filter((col) =>
                        selectedDayFilter === "all"
                            ? true
                            : String(Number(col.dayNumber) || 1) === selectedDayFilter
                    )
                    .map((column, columnIndex) => {
                        const computedColDate = computeDateForDay(baseDate, column.dayNumber);
                        return (
                            <div
                                key={column.id}
                                className="kanban-column"
                                draggable
                                onDragStart={(event) => {
                                    setDraggedColumnIndex(columnIndex);
                                    event.dataTransfer.effectAllowed = "move";
                                }}
                                onDragEnd={() => setDraggedColumnIndex(null)}
                                onDragOver={(event) => event.preventDefault()}
                                onDrop={(event) => {
                                    if (draggedCard) {
                                        handleCardDrop(event, column.id);
                                    } else {
                                        handleColumnDrop(event, columnIndex);
                                    }
                                }}
                            >
                                <div
                                    className="kanban-column-header"
                                    style={{ borderTop: `8px solid ${column.color}` }}
                                >
                                    <div className="kanban-column-heading-wrap">
                                        <span className="kanban-column-title">{column.title}</span>
                                        <span className="kanban-column-date">{computedColDate}</span>
                                    </div>
                                    <div className="kanban-column-actions">
                                        <span className="kanban-count" style={{ backgroundColor: column.color }}>
                                            {column.cards.length}
                                        </span>
                                        <button
                                            type="button"
                                            className="kanban-inline-add"
                                            aria-label={`${column.title}に日程を追加`}
                                            onClick={() => openCardEditor(null, column.id)}
                                        >
                                            +
                                        </button>
                                    </div>
                                </div>

                                <div
                                    className="kanban-card-list"
                                    onDragOver={(event) => event.preventDefault()}
                                    onDrop={(event) => {
                                        event.stopPropagation();
                                        if (draggedCard) {
                                            handleCardDrop(event, column.id);
                                        } else {
                                            handleColumnDrop(event, columnIndex);
                                        }
                                    }}
                                >
                                    {column.cards.map((card) => {
                                        const cardDay = card.dayNumber || column.dayNumber;
                                        const typeInfo = getTypeInfo(card.itemType);
                                        return (
                                            <button
                                                type="button"
                                                key={card.id}
                                                className="kanban-card"
                                                style={{ borderLeftColor: resolveCardBorderColor(card) }}
                                                draggable
                                                onDragStart={(event) => handleCardDragStart(event, card, column.id)}
                                                onDragEnd={() => setDraggedCard(null)}
                                                onClick={() => openCardEditor(card, column.id)}
                                            >
                                                <div className="kanban-card-top">
                                                    <span>
                                                        {cardDay}日目 ({computeDateForDay(baseDate, cardDay)})
                                                    </span>
                                                    <span>{formatTimeSlot(card.timeSlot) || "時間未定"}</span>
                                                </div>
                                                <h3 className="kanban-card-title">{card.title}</h3>
                                                {card.destination && (
                                                    <p className="kanban-card-route">
                                                        {typeInfo.label}: {card.destination}
                                                        {card.itemType === "move" && card.transport ? `（${card.transport}）` : ""}
                                                    </p>
                                                )}
                                                {card.desc && <p className="kanban-card-description">{card.desc}</p>}
                                                <span className="kanban-card-meta">
                                                    <span className="kanban-meta-badge">{typeInfo.badge}</span>
                                                    <span className="kanban-meta-badge">
                                                        💴 {formatMoney(card.cost, card.currency)}
                                                    </span>
                                                    {card.referenceUrl && <span className="kanban-meta-badge">🔗 URL</span>}
                                                    {card.bookingRef && (
                                                        <span className="kanban-meta-badge">🎫 {card.bookingRef}</span>
                                                    )}
                                                    {card.assignees.length > 0 && (
                                                        <span className="kanban-meta-badge">👤 {card.assignees.join(", ")}</span>
                                                    )}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        );
                    })}
            </div>

            {editor && (
                <div
                    className="kanban-modal-overlay"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) setEditor(null);
                    }}
                >
                    <section className="kanban-modal" role="dialog" aria-modal="true">
                        <form onSubmit={handleSave}>
                            <header className="kanban-modal-header">
                                <h3>{editor.isNew ? "新規カード作成" : "カード編集"}</h3>
                            </header>
                            <div className="kanban-modal-body">
                                <div className="kanban-form-grid">
                                    <div className="kanban-field">
                                        <label htmlFor="trip-day">何日目 *</label>
                                        <input
                                            id="trip-day"
                                            type="number"
                                            min={1}
                                            required
                                            value={draft.dayNumber}
                                            onChange={(e) => setDraft({ ...draft, dayNumber: e.target.value })}
                                        />
                                    </div>
                                    <div className="kanban-field">
                                        <label htmlFor="trip-time">時間</label>
                                        <input
                                            id="trip-time"
                                            type="time"
                                            step={60}
                                            value={draft.timeSlot}
                                            onChange={(e) => setDraft({ ...draft, timeSlot: e.target.value })}
                                        />
                                    </div>
                                </div>

                                <div className="kanban-form-grid">
                                    <div className="kanban-field">
                                        <label htmlFor="trip-type">区分</label>
                                        <select
                                            id="trip-type"
                                            value={draft.itemType}
                                            onChange={(e) => {
                                                const val = e.target.value;
                                                if (isItemType(val)) {
                                                    setDraft({
                                                        ...draft,
                                                        itemType: val,
                                                        borderColor: getDefaultColorForType(val),
                                                    });
                                                }
                                            }}
                                        >
                                            {ITEM_TYPE_OPTIONS.map((opt) => (
                                                <option key={opt.value} value={opt.value}>
                                                    {opt.label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="kanban-field">
                                        <label htmlFor="trip-border-color">左端ボーダー色</label>
                                        <div className="kanban-color-row">
                                            <input
                                                id="trip-border-color"
                                                type="color"
                                                className="kanban-color-picker"
                                                value={draft.borderColor}
                                                onChange={(e) => setDraft({ ...draft, borderColor: e.target.value })}
                                            />
                                            <div className="kanban-color-presets">
                                                {BORDER_COLOR_PRESETS.map((preset) => (
                                                    <button
                                                        key={preset.color}
                                                        type="button"
                                                        className={`kanban-color-swatch ${draft.borderColor.toLowerCase() === preset.color.toLowerCase()
                                                                ? "kanban-color-swatch-active"
                                                                : ""
                                                            }`}
                                                        style={{ backgroundColor: preset.color }}
                                                        title={preset.label}
                                                        onClick={() => setDraft({ ...draft, borderColor: preset.color })}
                                                    />
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="kanban-field">
                                    <label htmlFor="trip-destination">場所・ルート</label>
                                    <input
                                        id="trip-destination"
                                        value={draft.destination}
                                        onChange={(e) => setDraft({ ...draft, destination: e.target.value })}
                                    />
                                </div>

                                <div className="kanban-field">
                                    <label htmlFor="trip-transport">移動手段</label>
                                    <input
                                        id="trip-transport"
                                        value={draft.transport}
                                        onChange={(e) => setDraft({ ...draft, transport: e.target.value })}
                                    />
                                </div>

                                <div className="kanban-field">
                                    <label htmlFor="kanban-title">タイトル *</label>
                                    <input
                                        id="kanban-title"
                                        autoFocus
                                        required
                                        value={draft.title}
                                        onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                                    />
                                </div>

                                <div className="kanban-form-grid">
                                    <div className="kanban-field">
                                        <label htmlFor="trip-cost">費用</label>
                                        <input
                                            id="trip-cost"
                                            type="number"
                                            min={0}
                                            step={1}
                                            value={draft.cost}
                                            onChange={(e) => setDraft({ ...draft, cost: e.target.value })}
                                        />
                                    </div>
                                    <div className="kanban-field">
                                        <label htmlFor="trip-currency">通貨</label>
                                        <select
                                            id="trip-currency"
                                            value={draft.currency}
                                            onChange={(e) =>
                                                setDraft({ ...draft, currency: e.target.value === "HKD" ? "HKD" : "JPY" })
                                            }
                                        >
                                            <option value="JPY">JPY (¥)</option>
                                            <option value="HKD">HKD (HK$)</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="kanban-field">
                                    <label htmlFor="trip-url">参考URL</label>
                                    <input
                                        id="trip-url"
                                        type="url"
                                        value={draft.referenceUrl}
                                        onChange={(e) => setDraft({ ...draft, referenceUrl: e.target.value })}
                                    />
                                </div>

                                <div className="kanban-form-grid">
                                    <div className="kanban-field">
                                        <label htmlFor="trip-booking">予約番号・備考</label>
                                        <input
                                            id="trip-booking"
                                            value={draft.bookingRef}
                                            onChange={(e) => setDraft({ ...draft, bookingRef: e.target.value })}
                                        />
                                    </div>
                                    <div className="kanban-field">
                                        <label htmlFor="kanban-assignees">同行者 (カンマ区切り)</label>
                                        <input
                                            id="kanban-assignees"
                                            value={draft.assignees}
                                            onChange={(e) => setDraft({ ...draft, assignees: e.target.value })}
                                        />
                                    </div>
                                </div>

                                <div className="kanban-field">
                                    <label htmlFor="kanban-description">メモ・詳細</label>
                                    <textarea
                                        id="kanban-description"
                                        rows={2}
                                        value={draft.desc}
                                        onChange={(e) => setDraft({ ...draft, desc: e.target.value })}
                                    />
                                </div>

                                <div className="kanban-field">
                                    <label htmlFor="kanban-column">日程カラム</label>
                                    <select
                                        id="kanban-column"
                                        value={draft.col}
                                        onChange={(e) => {
                                            const nextColId = e.target.value;
                                            const foundCol = columns.find((c) => c.id === nextColId);
                                            setDraft({
                                                ...draft,
                                                col: nextColId,
                                                dayNumber: foundCol ? String(foundCol.dayNumber) : draft.dayNumber,
                                            });
                                        }}
                                    >
                                        {columns.map((column) => (
                                            <option key={column.id} value={column.id}>
                                                {column.title} ({computeDateForDay(baseDate, column.dayNumber)})
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                            <footer className="kanban-modal-footer">
                                <div>
                                    {!editor.isNew && (
                                        <button type="button" className="kanban-btn kanban-btn-red" onClick={handleDelete}>
                                            削除
                                        </button>
                                    )}
                                </div>
                                <div className="kanban-modal-footer-actions">
                                    <button type="button" className="kanban-btn" onClick={() => setEditor(null)}>
                                        キャンセル
                                    </button>
                                    <button type="submit" className="kanban-btn kanban-btn-green">
                                        保存
                                    </button>
                                </div>
                            </footer>
                        </form>
                    </section>
                </div>
            )}

            {toast && (
                <div className="kanban-toast" role="status" aria-live="polite">
                    {toast}
                </div>
            )}
        </section>
    );
}
