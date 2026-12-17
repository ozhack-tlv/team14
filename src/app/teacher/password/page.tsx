import { connection } from "next/server";
import { Suspense } from "react";
import { LogoMark } from "@/components/Brand";
import { Card, btn, input } from "@/components/ui";
import { requireTeacher } from "@/lib/auth";
import { changePasswordAction } from "@/app/auth-actions";

export default function Page({ searchParams }: PageProps<"/teacher/password">) {
  return (
    <Suspense>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/teacher/password">["searchParams"] }) {
  await connection();
  const user = await requireTeacher({ allowPasswordChange: true });
  const sp = await searchParams;
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-12">
      <div className="flex flex-col items-center gap-2 text-center">
        <LogoMark size={48} />
        <h1 className="text-2xl font-bold">בחירת סיסמה</h1>
        <p className="text-muted">שלום {user.name}. {user.mustChangePassword ? "זו הכניסה הראשונה שלכם, בחרו סיסמה אישית." : "בחרו סיסמה חדשה."}</p>
      </div>
      <Card>
        <form action={changePasswordAction} className="flex flex-col gap-4">
          {typeof sp.error === "string" && <p role="alert" className="rounded-xl bg-danger-soft p-3 text-sm text-danger">{sp.error}</p>}
          <label className="text-sm font-medium">סיסמה חדשה (לפחות 8 תווים)
            <input name="password" type="password" minLength={8} autoComplete="new-password" required className={input + " mt-1"} />
          </label>
          <label className="text-sm font-medium">אימות סיסמה
            <input name="confirm" type="password" minLength={8} autoComplete="new-password" required className={input + " mt-1"} />
          </label>
          <button className={btn}>שמירה והמשך</button>
        </form>
      </Card>
    </main>
  );
}
