"use client";

import { useEffect, useState, useTransition } from "react";
import { disablePush, enablePush, syncPush, testPush, type PushJSON, type Who } from "@/app/push-actions";

type State = "loading" | "hidden" | "ios" | "denied" | "off" | "on";

function keyBytes(base64url: string) {
  const b64 = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}
const sameKey = (a: ArrayBuffer | null, b: Uint8Array) => !!a && a.byteLength === b.length && new Uint8Array(a).every((x, i) => x === b[i]);

const Bell = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
  </svg>
);

/**
 * Phone alerts: the browser asks the user to allow notifications, then this device gets an alert on every change
 * that concerns them. Hidden when the site has no push key or the browser can't do it.
 */
export function PushButton({ publicKey, who, offText, onText }: { publicKey: string; who: Who; offText: string; onText: string }) {
  const [state, setState] = useState<State>("loading");
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();

  useEffect(() => {
    (async () => {
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window))
        return setState(ios && !standalone ? "ios" : "hidden");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
      const sub = await reg.pushManager.getSubscription();
      if (!sub) return setState("off");
      if (!sameKey(sub.options.applicationServerKey, keyBytes(publicKey))) { await sub.unsubscribe(); return setState("off"); }
      const { on } = await syncPush(sub.toJSON() as PushJSON, who);
      setState(on ? "on" : "off");
    })().catch(() => setState("hidden"));
  }, [publicKey, who]);

  const turnOn = () => start(async () => {
    setMsg("");
    try {
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
      const permission = await Notification.requestPermission(); // the browser's "Allow notifications?" prompt
      if (permission !== "granted") { setState(permission === "denied" ? "denied" : "off"); return; }
      const sub = (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }));
      const res = await enablePush(sub.toJSON() as PushJSON, who);
      if (!res.ok) { setMsg(res.error ?? "לא הצלחנו להפעיל התראות."); return; }
      setState("on");
      setMsg("ההתראות פועלות. אפשר לשלוח לעצמך בדיקה.");
    } catch {
      setMsg("לא הצלחנו להפעיל התראות בדפדפן הזה.");
    }
  });

  const turnOff = () => start(async () => {
    setMsg("");
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      const { stillUsed } = await disablePush(sub.endpoint, who);
      if (!stillUsed) await sub.unsubscribe();
    }
    setState("off");
  });

  const test = () => start(async () => {
    const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
    const { ok } = sub ? await testPush(sub.endpoint, who) : { ok: false };
    setMsg(ok ? "נשלחה התראת בדיקה. היא אמורה להופיע בעוד כמה שניות." : "לא הצלחנו לשלוח בדיקה. נסו לכבות ולהפעיל שוב.");
  });

  if (state === "loading" || state === "hidden") return null;
  const link = "font-semibold text-primary underline-offset-2 hover:underline disabled:opacity-60";
  return (
    <div role="status" className={`flex flex-wrap items-center print:hidden gap-x-3 gap-y-1.5 rounded-lg border px-3 py-2 text-sm ${state === "off" ? "border-primary/40 bg-primary-soft" : "border-line bg-card"}`}>
      <span className={state === "on" ? "text-success" : "text-primary"}><Bell /></span>
      {state === "ios" && <p className="min-w-0 flex-1">כדי לקבל התראות באייפון: לחצו על כפתור השיתוף, בחרו &quot;הוספה למסך הבית&quot;, ופתחו את האתר מהאייקון החדש.</p>}
      {state === "denied" && <p className="min-w-0 flex-1 text-muted">ההתראות חסומות בטלפון הזה. אפשר לאשר אותן בהגדרות הדפדפן, באתר הזה.</p>}
      {state === "off" && (
        <>
          <p className="min-w-0 flex-1">{offText}</p>
          <button type="button" onClick={turnOn} disabled={pending} className="inline-flex min-h-9 items-center rounded-lg bg-primary px-3 font-semibold text-white transition hover:bg-primary-strong disabled:opacity-60">
            {pending ? "רגע…" : "הפעלת התראות"}
          </button>
        </>
      )}
      {state === "on" && (
        <>
          <p className="min-w-0 flex-1">{onText}</p>
          <span className="flex gap-3">
            <button type="button" onClick={test} disabled={pending} className={link}>שליחת בדיקה</button>
            <button type="button" onClick={turnOff} disabled={pending} className={link + " !text-muted"}>כיבוי</button>
          </span>
        </>
      )}
      {msg && <p className="basis-full text-muted">{msg}</p>}
    </div>
  );
}
