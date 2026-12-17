import { connection } from "next/server";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/LoginForm";
import { getUser } from "@/lib/auth";

export default function Page({ searchParams }: PageProps<"/teacher/login">) {
  return (
    <Suspense>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/teacher/login">["searchParams"] }) {
  await connection();
  const user = await getUser();
  if (user) redirect("/teacher");
  const sp = await searchParams;
  return <LoginForm area="teacher" error={typeof sp.error === "string" ? sp.error : undefined} username={typeof sp.u === "string" ? sp.u : ""} />;
}
