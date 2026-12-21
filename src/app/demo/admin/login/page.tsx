"use client";
import { useRouter } from "next/navigation";
import { Card, btn } from "@/components/ui";
import { PRINCIPAL } from "@/app/demo/_lib/school";
import { mutate } from "@/app/demo/_lib/store";
import { DemoShell } from "@/app/demo/_lib/ui";

export default function DemoAdminLogin() {
  const router = useRouter();
  const enter = () => { mutate((d) => { d.me.admin = true; }); router.push("/demo/admin"); };
  return (
    <DemoShell>
      <div className="mx-auto max-w-md pt-6">
        <Card className="flex flex-col gap-4 text-center">
          <h1 className="text-2xl font-bold">כניסה להנהלה — התנסות חיה</h1>
          <p className="text-sm text-muted">בלי סיסמה: היכנסו בתור מנהלת המערכת ({PRINCIPAL.fullName}) כדי לשבץ מחליפים, לאשר שינויים ולפרסם לתלמידים.</p>
          <button type="button" onClick={enter} className={btn + " w-full"}>כניסה ללוח הבקרה</button>
        </Card>
      </div>
    </DemoShell>
  );
}
