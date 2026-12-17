"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { moveLessonDnD } from "../actions";

export type Cell = {
  lessonId: string; subject: string; sub: string; room: string | null; status: "regular" | "moved" | "cancelled" | "substitute";
  note: string | null; locked: boolean; href: string; selected: boolean; original?: number | null;
  roomChanged?: boolean; draft?: boolean;
};
export type PeriodRow = { period: number; time: string; cells: Cell[]; external?: string[] };

// Same state language as the student view: icon + word, hatching for cancelled, dashed frame for unpublished.
const TAG: Record<Exclude<Cell["status"], "regular">, { icon: string; text: string; cls: string }> = {
  moved: { icon: "↕", text: "שעה אחרת", cls: "bg-primary-soft text-primary-strong" },
  cancelled: { icon: "✕", text: "מבוטל", cls: "bg-danger-soft text-danger" },
  substitute: { icon: "⇄", text: "מילוי מקום", cls: "bg-warn-soft text-warn" },
};

const visibleCells = (cells: Cell[]) => (cells.length > 3 ? cells.slice(0, 2) : cells);

/** Day board: a calendar-like column of periods. Desktop: drag a lesson onto another period. */
export function DragBoard({ date, rows, editable }: { date: string; rows: PeriodRow[]; editable: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [over, setOver] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const drop = (period: number, lessonId: string) => {
    setOver(null);
    start(async () => {
      const r = await moveLessonDnD(date, lessonId, period);
      setError(r.ok ? null : r.message);
      router.refresh();
    });
  };

  return (
    <div aria-busy={pending} className={`flex flex-col overflow-hidden rounded-xl border border-line bg-card ${pending ? "opacity-60" : ""}`}>
      {error && <p role="alert" className="bg-danger-soft px-3 py-2 text-sm font-medium text-danger">{error}</p>}
      {rows.map((row) => (
        <div
          key={row.period}
          onDragOver={editable ? (e) => { e.preventDefault(); setOver(row.period); } : undefined}
          onDragLeave={() => setOver(null)}
          onDrop={editable ? (e) => { e.preventDefault(); const id = e.dataTransfer.getData("text/plain"); if (id) drop(row.period, id); } : undefined}
          className={`flex gap-3 border-b border-line px-2 py-1.5 transition-colors last:border-0 ${over === row.period ? "bg-primary-soft/60" : ""}`}
        >
          <div className="flex w-12 shrink-0 flex-col items-center justify-center">
            <div className="text-base font-bold">{row.period}</div>
            <div dir="ltr" className="tnum text-[11px] leading-tight text-muted">{row.time.split("–")[0]}</div>
          </div>
          <div className="grid flex-1 gap-1.5 sm:grid-cols-2 xl:grid-cols-3">
            {visibleCells(row.cells).map((c) => <CellLink key={c.lessonId} c={c} editable={editable} />)}
            {row.cells.length > 3 && (
              <details className="sm:col-span-2 xl:col-span-3" open={row.cells.slice(2).some((c) => c.selected)}>
                <summary className="text-sm font-medium text-primary hover:underline">+{row.cells.length - 2} קבוצות מקבילות</summary>
                <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2 xl:grid-cols-3">
                  {row.cells.slice(2).map((c) => <CellLink key={c.lessonId} c={c} editable={editable} />)}
                </div>
              </details>
            )}
            {row.external?.map((e, i) => <div key={i} className="rounded-lg border border-dashed border-line px-2.5 py-1.5 text-sm text-muted">{e}, חמד״ע (מחוץ למערכת)</div>)}
            {row.cells.length === 0 && !row.external?.length && <div className="self-center text-sm text-muted/80">{editable ? "פנוי" : "—"}</div>}
          </div>
        </div>
      ))}
    </div>
  );
}

function CellLink({ c, editable }: { c: Cell; editable: boolean }) {
  return (
    <Link
        href={c.href}
      draggable={editable && !c.locked && c.status !== "cancelled"}
      onDragStart={(e) => e.dataTransfer.setData("text/plain", c.lessonId)}
      aria-current={c.selected ? "true" : undefined}
      className={`rounded-lg border px-2.5 py-1.5 text-sm transition-colors hover:border-primary ${c.status === "cancelled" ? "hatch border-danger/30" : "border-line bg-card"} ${c.draft ? "draft-frame" : ""} ${c.selected ? "!border-primary ring-2 ring-primary" : ""}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
        <strong className={c.status === "cancelled" ? "text-danger line-through decoration-2" : ""}>{c.subject}</strong>
        <span className="flex flex-wrap gap-1">
          {c.status !== "regular" && <span className={`inline-flex items-center gap-0.5 rounded px-1.5 text-[11px] font-semibold ${TAG[c.status].cls}`}><span aria-hidden>{TAG[c.status].icon}</span>{c.status === "moved" && c.original ? `משעה ${c.original}` : TAG[c.status].text}</span>}
          {c.roomChanged && c.status !== "cancelled" && <span className="inline-flex items-center gap-0.5 rounded bg-primary-soft px-1.5 text-[11px] font-semibold text-primary-strong"><span aria-hidden>⌂</span>חדר אחר</span>}
          {c.draft && <span className="inline-flex items-center gap-0.5 rounded bg-warn-soft px-1.5 text-[11px] font-semibold text-warn"><span aria-hidden>◌</span>טיוטה</span>}
        </span>
      </div>
      {c.status !== "cancelled" && <div className="flex items-center text-xs text-muted"><span className="truncate">{c.sub}</span>{c.room && <span className="shrink-0">, {c.room}</span>}{c.locked && <span className="shrink-0" title="נעול"> 🔒<span className="sr-only">נעול</span></span>}</div>}
      {c.note && <div className="mt-0.5 text-xs text-muted">הערה: {c.note}</div>}
    </Link>
  );
}
