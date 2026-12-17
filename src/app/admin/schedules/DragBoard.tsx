"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { moveLessonDnD } from "../actions";

export type Cell = {
  lessonId: string; subject: string; sub: string; room: string | null; status: "regular" | "moved" | "cancelled" | "substitute";
  note: string | null; locked: boolean; href: string; selected: boolean; original?: number | null;
};
export type PeriodRow = { period: number; time: string; cells: Cell[]; external?: string[] };

const STATUS: Record<Cell["status"], { label: string; cls: string }> = {
  regular: { label: "", cls: "border-line bg-card" },
  moved: { label: "הועבר", cls: "border-primary/40 bg-primary-soft" },
  cancelled: { label: "בוטל", cls: "border-danger/40 bg-danger-soft" },
  substitute: { label: "מחליף/ה", cls: "border-warn/40 bg-warn-soft" },
};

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
    <div className={`flex flex-col gap-2 ${pending ? "opacity-60" : ""}`}>
      {error && <p role="alert" className="rounded-xl bg-danger-soft p-3 text-sm text-danger">{error}</p>}
      {rows.map((row) => (
        <div
          key={row.period}
          onDragOver={editable ? (e) => { e.preventDefault(); setOver(row.period); } : undefined}
          onDragLeave={() => setOver(null)}
          onDrop={editable ? (e) => { e.preventDefault(); const id = e.dataTransfer.getData("text/plain"); if (id) drop(row.period, id); } : undefined}
          className={`flex gap-3 rounded-2xl border p-3 transition ${over === row.period ? "border-primary bg-primary-soft/50" : "border-line bg-bg/60"}`}
        >
          <div className="w-14 shrink-0 text-center">
            <div className="grid size-9 place-items-center rounded-lg bg-primary-soft text-lg font-bold text-primary">{row.period}</div>
            <div dir="ltr" className="mt-1 text-[11px] leading-tight text-muted">{row.time}</div>
          </div>
          <div className="grid flex-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {row.cells.map((c) => (
              <Link
                key={c.lessonId}
                href={c.href}
                draggable={editable && !c.locked}
                onDragStart={(e) => e.dataTransfer.setData("text/plain", c.lessonId)}
                className={`rounded-xl border p-2.5 text-sm shadow-sm transition hover:shadow ${STATUS[c.status].cls} ${c.selected ? "ring-2 ring-primary" : ""}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <strong className={c.status === "cancelled" ? "line-through" : ""}>{c.subject}</strong>
                  {STATUS[c.status].label && <span className="shrink-0 text-[11px] font-semibold">{STATUS[c.status].label}{c.status === "moved" && c.original ? ` משעה ${c.original}` : ""}</span>}
                </div>
                <div className="text-muted">{c.sub}</div>
                <div className="flex items-center gap-2 text-xs text-muted">{c.room && <span>{c.room}</span>}{c.locked && <span title="נעול">🔒</span>}</div>
                {c.note && <div className="mt-1 text-xs italic text-muted">{c.note}</div>}
              </Link>
            ))}
            {row.external?.map((e, i) => <div key={i} className="rounded-xl border border-dashed border-line p-2.5 text-sm text-muted">{e} · חמד״ע (מחוץ למערכת)</div>)}
            {row.cells.length === 0 && !row.external?.length && <div className="self-center text-sm text-muted">{editable ? "פנוי. אפשר לגרור לכאן שיעור." : "—"}</div>}
          </div>
        </div>
      ))}
    </div>
  );
}
