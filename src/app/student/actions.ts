"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";

// The student's choice lives on THEIR device (cookie). No account, no personal data.
const YEAR = 60 * 60 * 24 * 365;
const opts = { path: "/", sameSite: "lax" as const, maxAge: YEAR, secure: process.env.NODE_ENV === "production" };

export async function chooseClass(formData: FormData) {
  const classId = String(formData.get("classId") ?? "");
  const [c] = await sql`select id from classes where id = ${classId}`;
  if (!c) redirect("/student?change=1");
  const store = await cookies();
  store.set("sf_class", classId, opts);
  store.delete("sf_groups");
  // Step 2: if the class has majors / groups, let the student pick theirs (skippable).
  const [g] = await sql`select 1 from study_group_classes sc join study_groups g on g.id = sc.group_id
                        where sc.class_id = ${classId} and g.kind <> 'whole_class' limit 1`;
  redirect(g ? "/student/groups?step=2" : "/student");
}

export async function saveGroups(formData: FormData) {
  const store = await cookies();
  const classId = store.get("sf_class")?.value;
  if (!classId) redirect("/student?change=1");
  const picked = formData.getAll("g").map(String);
  const valid = picked.length
    ? ((await sql`select group_id from study_group_classes where class_id = ${classId} and group_id = any(${picked}::text[])`) as { group_id: string }[]).map((r) => r.group_id)
    : [];
  if (valid.length) store.set("sf_groups", valid.join(","), opts);
  else store.delete("sf_groups");
  redirect("/student");
}
