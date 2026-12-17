"use server";

import { redirect } from "next/navigation";
import { endSession, getUser, login, setPassword } from "@/lib/auth";

export async function loginAction(formData: FormData) {
  const area = formData.get("area") === "admin" ? "admin" : "teacher";
  const error = await login(String(formData.get("username") ?? ""), String(formData.get("password") ?? ""));
  if (error) redirect(`/${area}/login?error=${encodeURIComponent(error)}`);
  const user = await getUser();
  redirect(area === "admin" && user?.isAdmin ? "/admin" : "/teacher");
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
