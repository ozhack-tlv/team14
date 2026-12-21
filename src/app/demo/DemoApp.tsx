"use client";

import { useEffect, useReducer, useRef, useState } from "react";
import { LogoMark } from "@/components/Brand";
import { SEED, TEACHERS, lessonById, nowHHMM, type Push, type Reason, type Role, type State, REASONS, BELLS } from "./data";
import { AdminView, StudentView, SubView, TeacherView } from "./views";

// Everything lives in this browser tab (and localStorage), so hundreds of people can try it at once: no server, no database.
const KEY = "schoolflow-demo-v1";

export type Action =
  | { type: "load"; state: State }
  | { type: "reset" }
  | { type: "major"; slot: "a" | "b"; value: string }
  | { type: "report"; reason: Reason; scope: "day" | "from5" }
  | { type: "unreport" }
  | { type: "assign"; lessonId: string; sub: string }
  | { type: "confirm"; lessonId: string }
  | { type: "decline"; lessonId: string }
  | { type: "read"; role: Role };

type NewPush = Omit<Push, "id" | "at" | "read">;
const where = (lessonId: string) => {
  const l = lessonById(lessonId);
  return { l, text: `${l.subject}, י׳2, שעה ${l.period} (${BELLS[l.period][0]})` };
};

function reduce(state: State, a: Action): State {
  const push = (s: State, items: NewPush[]): State => ({
    ...s,
    nextId: s.nextId + items.length,
    pushes: [...s.pushes, ...items.map((p, i) => ({ ...p, id: s.nextId + i, at: nowHHMM(), read: false }))].slice(-30),
  });
  switch (a.type) {
    case "load": return a.state;
    case "reset": return SEED;
    case "major": return { ...state, majors: { ...state.majors, [a.slot]: a.value } as State["majors"] };
    case "report": {
      if (state.cases.some((c) => c.lessonId === "l6")) return state;
      const s = { ...state, cases: [...state.cases, { lessonId: "l6", absent: "michal", reason: a.reason, reportedAt: nowHHMM(), status: "open" as const, declined: [] }] };
      return push(s, [{ role: "admin", to: "ההנהלה", title: "דיווח היעדרות: מיכל אברהם", body: `${REASONS[a.reason]}, היום${a.scope === "from5" ? " משעה 5" : ""}. ספרות, י׳2, שעה 6 צריכה מחליף/ה.` }]);
    }
    case "unreport": {
      const c = state.cases.find((x) => x.lessonId === "l6");
      if (!c) return state;
      const s = { ...state, cases: state.cases.filter((x) => x.lessonId !== "l6") };
      return push(s, [
        { role: "admin", to: "ההנהלה", title: "מיכל אברהם ביטלה את הדיווח", body: "היא מגיעה בכל זאת. השיעור חוזר למערכת הרגילה." },
        ...(c.sub ? [{ role: c.sub === "noa" ? ("sub" as const) : undefined, to: TEACHERS[c.sub].name, title: "בוטל השיבוץ שלך כמחליף/ה", body: "ספרות, י׳2, שעה 6. אין צורך להגיע." }] : []),
      ]);
    }
    case "assign": {
      const s = { ...state, cases: state.cases.map((c) => (c.lessonId === a.lessonId ? { ...c, status: "assigned" as const, sub: a.sub } : c)) };
      const { l, text } = where(a.lessonId);
      const name = TEACHERS[a.sub].name;
      return push(s, [
        { role: a.sub === "noa" ? "sub" : undefined, to: name, title: `שובצת כמחליף/ה ב${l.subject} (י׳2)`, body: `שעה ${l.period}, \u2066${BELLS[l.period][0]}–${BELLS[l.period][1]}\u2069, ${l.room}. היום.` },
        { role: "student", to: "תלמידי י׳2", title: "שינוי במערכת היום", body: `${text}: מילוי מקום, ${name}.` },
      ]);
    }
    case "confirm": {
      const c = state.cases.find((x) => x.lessonId === a.lessonId);
      if (!c?.sub) return state;
      const s = { ...state, cases: state.cases.map((x) => (x.lessonId === a.lessonId ? { ...x, status: "confirmed" as const } : x)) };
      return push(s, [{ role: "admin", to: "ההנהלה", title: `${TEACHERS[c.sub].name} אישר/ה את השיבוץ`, body: `מילוי מקום: ${where(a.lessonId).text}.` }]);
    }
    case "decline": {
      const c = state.cases.find((x) => x.lessonId === a.lessonId);
      if (!c?.sub) return state;
      const s = { ...state, cases: state.cases.map((x) => (x.lessonId === a.lessonId ? { ...x, status: "open" as const, sub: undefined, declined: [...x.declined, c.sub!] } : x)) };
      return push(s, [{ role: "admin", to: "ההנהלה", title: `${TEACHERS[c.sub].name} לא יכול/ה למלא מקום`, body: `${where(a.lessonId).text}. השיעור חזר לרשימת הפתוחים.` }]);
    }
    case "read": return { ...state, pushes: state.pushes.map((p) => (p.role === a.role ? { ...p, read: true } : p)) };
  }
}

const TABS: { role: Role; label: string; who: string }[] = [
  { role: "student", label: "תלמיד", who: "י׳2" },
  { role: "teacher", label: "מורה", who: "מיכל" },
  { role: "admin", label: "הנהלה", who: "לוח בקרה" },
  { role: "sub", label: "מורה מחליף", who: "נועה" },
];

export function DemoApp() {
  const [state, dispatch] = useReducer(reduce, SEED);
  const [role, setRole] = useState<Role>("student");
  const [toasts, setToasts] = useState<Push[]>([]);
  const loaded = useRef(false);
  const lastSeen = useRef(0);

  // restore this visitor's demo (only after mount, so the server HTML and the first render match)
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as State | null;
      if (saved?.cases && saved.majors) dispatch({ type: "load", state: saved });
      lastSeen.current = saved?.nextId ?? SEED.nextId;
    } catch { /* a broken save just means a fresh demo */ }
    loaded.current = true;
  }, []);
  useEffect(() => {
    if (loaded.current) localStorage.setItem(KEY, JSON.stringify(state));
  }, [state]);

  // new alerts pop up like phone notifications
  useEffect(() => {
    const fresh = state.pushes.filter((p) => p.id >= lastSeen.current);
    if (!fresh.length) return;
    lastSeen.current = state.nextId;
    setToasts((t) => [...t, ...fresh].slice(-2));
    const ids = fresh.map((p) => p.id);
    const timer = setTimeout(() => setToasts((t) => t.filter((x) => !ids.includes(x.id))), 6500);
    return () => clearTimeout(timer);
  }, [state.pushes, state.nextId]);

  // what is on screen counts as read
  useEffect(() => {
    if (state.pushes.some((p) => p.role === role && !p.read)) dispatch({ type: "read", role });
  }, [role, state.pushes]);

  const go = (r: Role) => { setRole(r); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const reset = () => { dispatch({ type: "reset" }); lastSeen.current = SEED.nextId; setToasts([]); go("student"); };
  const unread = (r: Role) => state.pushes.filter((p) => p.role === r && !p.read).length;

  return (
    <div className="flex min-h-full flex-1 flex-col">
      {/* 1. live-demo banner */}
      <div className="border-b border-primary/15 bg-primary-soft">
        <div className="mx-auto flex max-w-2xl items-center gap-2.5 px-4 py-2">
          <span aria-hidden className="relative flex size-2.5 shrink-0"><span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-50 motion-reduce:animate-none" /><span className="relative inline-flex size-2.5 rounded-full bg-success" /></span>
          <LogoMark size={20} />
          <p className="min-w-0 flex-1 whitespace-nowrap text-[13px] font-semibold text-primary-strong sm:text-sm">מצב התנסות חי — <span dir="ltr" className="font-serif">SchoolFlow</span></p>
          <button type="button" onClick={reset} className="shrink-0 rounded-md border border-primary/30 bg-card px-2.5 py-1 text-sm font-semibold text-primary transition-colors hover:border-primary">איפוס דמו</button>
        </div>
      </div>

      {/* 2. role switcher */}
      <header className="sticky top-0 z-30 border-b border-line bg-card">
        <div className="mx-auto max-w-2xl px-3 py-2">
          <div role="tablist" aria-label="תפקיד" className="grid grid-cols-4 gap-1 rounded-xl bg-bg p-1">
            {TABS.map((t) => {
              const on = role === t.role, n = unread(t.role);
              return (
                <button key={t.role} type="button" role="tab" id={`tab-${t.role}`} aria-selected={on} aria-controls="demo-panel" onClick={() => go(t.role)}
                  className={`relative flex min-h-12 flex-col items-center justify-center rounded-lg px-1 leading-tight transition-colors ${on ? "bg-primary text-white" : "text-fg hover:bg-primary-soft"}`}>
                  <span className="text-sm font-bold">{t.label}</span>
                  <span className={`text-[11px] ${on ? "text-white/80" : "text-muted"}`}>{t.who}</span>
                  {n > 0 && !on && <span className="absolute -top-1 end-1 grid min-w-5 place-items-center rounded-full bg-danger px-1 text-[11px] font-bold text-white" aria-label={`${n} התראות חדשות`}>{n}</span>}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main id="demo-panel" role="tabpanel" aria-labelledby={`tab-${role}`} className="mx-auto w-full max-w-2xl flex-1 px-4 pb-12 pt-4">
        {role === "student" && <StudentView state={state} dispatch={dispatch} go={go} />}
        {role === "teacher" && <TeacherView state={state} dispatch={dispatch} go={go} />}
        {role === "admin" && <AdminView state={state} dispatch={dispatch} go={go} />}
        {role === "sub" && <SubView state={state} dispatch={dispatch} go={go} />}
      </main>

      <footer className="px-4 pb-6 text-center text-xs text-muted">
        דמו עם נתונים לדוגמה. שום דבר לא נשמר בשרת: ההתנסות נשארת רק במכשיר שלך.
      </footer>

      {/* simulated phone notifications */}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-2 z-50 mx-auto flex max-w-md flex-col gap-2 px-3">
        {toasts.map((t) => (
          <div key={t.id} className="enter pointer-events-auto rounded-2xl border border-line bg-card/97 p-3 shadow-[0_12px_32px_-12px_rgb(41_37_45/0.45)] backdrop-blur">
            <div className="flex items-center gap-2 text-xs text-muted">
              <span aria-hidden className="grid size-5 place-items-center rounded-md bg-primary"><svg viewBox="0 0 32 32" className="size-3.5" fill="none" stroke="#fff" strokeWidth="3" strokeLinejoin="round"><path d="M16 3.5 27 9.5v13L16 28.5 5 22.5v-13z" /><path d="M5 9.5 16 15.5 27 9.5M16 15.5v13" /></svg></span>
              <span dir="ltr" className="font-semibold text-fg">SchoolFlow</span>
              <span className="ms-auto">עכשיו</span>
            </div>
            <p className="mt-1 font-bold">{t.title}</p>
            <p className="text-sm">{t.body}</p>
            <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-muted">
              <span>התראה לטלפון של: {t.to}</span>
              <span className="flex gap-3">
                {t.role && t.role !== role && <button type="button" onClick={() => { go(t.role!); setToasts((x) => x.filter((y) => y.id !== t.id)); }} className="font-semibold text-primary hover:underline">לצפייה</button>}
                <button type="button" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))} className="hover:text-fg" aria-label="סגירת ההתראה">סגירה</button>
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
