"use server";

import { redirect } from "next/navigation";
import { endSession, getUser, login, setPassword } from "@/lib/auth";

export async function loginAction(formData: FormData) {
  const area = formData.get("area") === "admin" ? "admin" : "teacher";
  const username = String(formData.get("username") ?? "");
  const error = await login(username, String(formData.get("password") ?? ""));
  // keep the typed name (never the password) so only the password needs retyping
  if (error) redirect(`/${area}/login?error=${encodeURIComponent(error)}&u=${encodeURIComponent(username.slice(0, 60))}`);
  const user = await getUser();
  redirect(user?.adminOnly ? "/admin/reports" : area === "admin" && user?.isAdmin ? "/admin" : "/teacher");
}

export async function logoutAction() {
  await endSession();
  redirect("/");
}

export async function changePasswordAction(formData: FormData) {
  const user = await getUser();
  if (!user) redirect("/teacher/login");
  const a = String(formData.get("password") ?? "");
  const b = String(formData.get("confirm") ?? "");
  if (a.length < 8) redirect("/teacher/password?error=" + encodeURIComponent("הסיסמה חייבת להכיל לפחות 8 תווים."));
  if (a !== b) redirect("/teacher/password?error=" + encodeURIComponent("הסיסמאות אינן זהות."));
  await setPassword(user.id, a);
  redirect("/teacher");
}
