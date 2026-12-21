"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const KEY = "schoolflow-a11y";
const STEPS = [90, 100, 110, 120, 130];
const DEFAULT_STEP = 1;

type Toggles = { contrast: boolean; grayscale: boolean; links: boolean; readable: boolean; motion: boolean };
type Settings = Toggles & { step: number };
const DEFAULTS: Settings = { step: DEFAULT_STEP, contrast: false, grayscale: false, links: false, readable: false, motion: false };

const ATTRS: [keyof Toggles, string, string][] = [
  ["contrast", "data-a11y-contrast", "high"],
  ["grayscale", "data-a11y-grayscale", "true"],
  ["links", "data-a11y-links", "true"],
  ["readable", "data-a11y-readable", "true"],
  ["motion", "data-a11y-reduce-motion", "true"],
];

const OPTIONS: [keyof Toggles, string, React.ReactNode][] = [
  ["contrast", "ניגודיות גבוהה", <><circle cx="12" cy="12" r="9" /><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" stroke="none" /></>],
  ["grayscale", "גווני אפור", <><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M7 17h10M7 12h10M7 7h10" /></>],
  ["links", "הדגשת קישורים", <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>],
  ["readable", "גופן קריא", <><path d="M5 19 12 5l7 14M8 14h8" /></>],
  ["motion", "עצירת אנימציות", <><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></>],
];

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULTS;
    const p = JSON.parse(raw) as Partial<Settings>;
    const step = typeof p.step === "number" && p.step >= 0 && p.step < STEPS.length ? Math.floor(p.step) : DEFAULT_STEP;
    return { step, contrast: !!p.contrast, grayscale: !!p.grayscale, links: !!p.links, readable: !!p.readable, motion: !!p.motion };
  } catch {
    return DEFAULTS;
  }
}

function apply(s: Settings) {
  const el = document.documentElement;
  if (s.step === DEFAULT_STEP) el.style.removeProperty("font-size");
  else el.style.fontSize = STEPS[s.step] + "%";
  for (const [k, attr, val] of ATTRS) {
    if (s[k]) el.setAttribute(attr, val);
    else el.removeAttribute(attr);
  }
}

function A11yIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden focusable="false">
      <circle cx="12" cy="4" r="2.1" />
      <path d="M3.6 7.3a1.2 1.2 0 0 1 1.45-.86c2.2.55 4.55.86 6.95.86s4.75-.31 6.95-.86a1.2 1.2 0 0 1 .58 2.33c-1.9.47-3.86.78-5.83.9v3.1l2.28 7.2a1.2 1.2 0 0 1-2.29.72L12 15.9l-1.69 4.75a1.2 1.2 0 0 1-2.29-.72l2.28-7.2v-3.1c-1.97-.12-3.93-.43-5.83-.9A1.2 1.2 0 0 1 3.6 7.3Z" />
    </svg>
  );
}

function Icon({ children }: { children: React.ReactNode }) {
  return <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">{children}</svg>;
}

/** Site-wide accessibility menu (real app and /demo). Settings persist in localStorage under "schoolflow-a11y". */
export function AccessibilityMenu() {
  const [s, setS] = useState<Settings>(DEFAULTS);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const hydrated = useRef(false);

  // Restore saved settings (an inline script in the layout already applied them before paint).
  useEffect(() => {
    if (!hydrated.current) {
      hydrated.current = true;
      const saved = load();
      apply(saved);
      setS(saved);
      return;
    }
    apply(s);
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ }
  }, [s]);

  const close = useCallback((focusButton = true) => {
    setOpen(false);
    if (focusButton) btnRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.querySelector<HTMLElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
    const onDown = (e: PointerEvent) => { if (rootRef.current && !rootRef.current.contains(e.target as Node)) close(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onDown); };
  }, [open, close]);

  const active = s.step !== DEFAULT_STEP || ATTRS.some(([k]) => s[k]);
  const update = (patch: Partial<Settings>) => setS((prev) => ({ ...prev, ...patch }));

  return (
    <div ref={rootRef} data-a11y-widget className="a11y-widget print:hidden" dir="rtl">
      {open && (
        <div ref={panelRef} id="a11y-panel" role="dialog" aria-modal="false" aria-label="הגדרות נגישות" className="a11y-panel">
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-fg"><A11yIcon className="size-5 text-primary" />הגדרות נגישות</h2>
            <button type="button" onClick={() => close()} aria-label="סגירת תפריט הנגישות" className="grid size-9 place-items-center rounded-lg text-muted hover:bg-primary-soft hover:text-fg">
              <Icon><path d="M6 6l12 12M18 6 6 18" /></Icon>
            </button>
          </div>

          <div className="flex flex-col gap-3 p-3">
            <div className="rounded-xl border border-line bg-bg/60 p-2.5">
              <div className="mb-2 flex items-center justify-between px-1 text-sm font-semibold text-fg">
                <span>גודל טקסט</span>
                <span className="tnum text-muted" aria-live="polite">{STEPS[s.step]}%</span>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => update({ step: Math.max(0, s.step - 1) })} disabled={s.step === 0} aria-label="הקטנת טקסט" className="a11y-step">א-</button>
                <div className="flex flex-1 items-center justify-center gap-1.5" aria-hidden>
                  {STEPS.map((p, i) => <span key={p} className={"h-1.5 rounded-full " + (i === s.step ? "w-5 bg-primary" : "w-1.5 bg-line-strong/50")} />)}
                </div>
                <button type="button" onClick={() => update({ step: Math.min(STEPS.length - 1, s.step + 1) })} disabled={s.step === STEPS.length - 1} aria-label="הגדלת טקסט" className="a11y-step">א+</button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {OPTIONS.map(([k, label, icon]) => {
                const on = s[k];
                return (
                  <button key={k} type="button" aria-pressed={on} onClick={() => update({ [k]: !on } as Partial<Settings>)} className={"a11y-option" + (on ? " is-on" : "")}>
                    <Icon>{icon}</Icon>
                    <span className="flex-1 text-start leading-tight">{label}</span>
                    <span aria-hidden className={"grid size-4 shrink-0 place-items-center rounded-full border " + (on ? "border-primary bg-primary text-white" : "border-line-strong/60")}>
                      {on && <svg viewBox="0 0 24 24" className="size-3" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5L20 7" /></svg>}
                    </span>
                  </button>
                );
              })}
            </div>

            <button type="button" onClick={() => setS(DEFAULTS)} disabled={!active} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line-strong/50 bg-card px-3 text-sm font-semibold text-fg hover:bg-primary-soft disabled:cursor-default disabled:opacity-45">
              <Icon><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></Icon>
              איפוס הגדרות נגישות
            </button>
          </div>

          <p className="border-t border-line bg-bg/60 whitespace-nowrap px-3 py-2.5 text-center text-xs text-muted">האתר מותאם לנגישות (תקן ת״י <span dir="ltr">5568 / WCAG 2.1 AA</span>)</p>
        </div>
      )}

      <button
        ref={btnRef}
        type="button"
        onClick={() => (open ? close(false) : setOpen(true))}
        aria-label="תפריט נגישות"
        aria-expanded={open}
        aria-controls={open ? "a11y-panel" : undefined}
        aria-haspopup="dialog"
        title="נגישות"
        className="a11y-fab"
      >
        <A11yIcon className="size-6" />
        {active && <span aria-hidden className="a11y-dot" />}
      </button>
    </div>
  );
}
