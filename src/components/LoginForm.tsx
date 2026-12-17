import { LogoMark } from "@/components/Brand";
import { Card, Notice, btn, input } from "@/components/ui";
import { loginAction } from "@/app/auth-actions";

export function LoginForm({ area, error, username = "" }: { area: "teacher" | "admin"; error?: string; username?: string }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-12">
      <div className="flex flex-col items-center gap-2 text-center">
        <LogoMark size={48} />
        <h1 className="text-2xl font-bold">{area === "admin" ? "כניסה להנהלה" : "כניסה למורים"}</h1>
        <p className="text-muted">הכניסו את שם המשתמש והסיסמה שקיבלתם מהמנהלת.</p>
      </div>
      <Card>
        <form action={loginAction} className="flex flex-col gap-4">
          <input type="hidden" name="area" value={area} />
          {error && <Notice tone="danger">{error}</Notice>}
          <label className="flex flex-col gap-1 text-sm font-medium">שם משתמש
            <input name="username" autoComplete="username" required defaultValue={username} className={input} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">סיסמה
            <input name="password" type="password" autoComplete="current-password" required autoFocus={!!username} className={input} />
          </label>
          <button className={btn}>כניסה</button>
        </form>
      </Card>
      <p className="text-center text-sm text-muted">שם המשתמש הוא השם שלכם כפי שמופיע במערכת. לא קיבלתם סיסמה? פנו למנהלת.</p>
    </main>
  );
}
