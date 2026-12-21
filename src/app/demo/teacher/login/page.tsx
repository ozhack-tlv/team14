"use client";
import { useRouter } from "next/navigation";
import { Badge, Card, btn } from "@/components/ui";
import { DEMO_TEACHERS } from "@/app/demo/_lib/school";
import { useDB } from "@/app/demo/_lib/store";
import { DemoLoading, DemoShell } from "@/app/demo/_lib/ui";
import { signIn } from "../_actions";
import { myDivisions } from "../_data";

export default function DemoTeacherLogin() {
  const db = useDB();
  const router = useRouter();
  if (!db) return <DemoLoading />;
  const featured = DEMO_TEACHERS.map((id) => db.teachers.find((t) => t.id === id)).filter((t): t is NonNullable<typeof t> => !!t && t.active);
  const rest = db.teachers.filter((t) => t.active && !DEMO_TEACHERS.includes(t.id));
  const pick = (id: string) => { signIn(id); router.push("/demo/teacher"); };

  return (
    <DemoShell>
      <div className="mx-auto flex max-w-2xl flex-col gap-5">
        <div>
          <h1 className="text-2xl font-bold">כניסה למורים — התנסות חיה</h1>
          <p className="mt-1 text-muted">בלי סיסמה: בחרו מורה כדי לראות את המערכת האישית, הזמינות, מילויי המקום ודיווח ההיעדרות.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {featured.map((t) => (
            <Card key={t.id} className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-lg font-bold">{t.fullName}</span>
                <div className="flex gap-1">
                  {myDivisions(t.id).map((d) => <Badge key={d} tone={d === "middle" ? "warn" : "primary"}>{d === "middle" ? "ביניים" : "עליונה"}</Badge>)}
                </div>
              </div>
              <button type="button" onClick={() => pick(t.id)} className={btn + " w-full"}>כניסה בתור {t.fullName}</button>
            </Card>
          ))}
        </div>
        {rest.length > 0 && (
          <Card>
            <h2 className="mb-3 font-bold">עוד מורים בבית הספר</h2>
            <div className="flex flex-wrap gap-2">
              {rest.map((t) => (
                <button key={t.id} type="button" onClick={() => pick(t.id)} className="rounded-lg border border-line bg-bg px-3 py-1.5 text-sm font-medium hover:border-primary hover:text-primary">{t.fullName}</button>
              ))}
            </div>
          </Card>
        )}
      </div>
    </DemoShell>
  );
}
