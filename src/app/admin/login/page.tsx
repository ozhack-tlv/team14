import { connection } from "next/server";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/LoginForm";
import { getUser } from "@/lib/auth";

export default function Page({ searchParams }: PageProps<"/admin/login">) {
  return (
    <Suspense>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/admin/login">["searchParams"] }) {
  await connection();
  const user = await getUser();
  if (user?.isAdmin) redirect("/admin");
  const sp = await searchParams;
  return <LoginForm area="admin" error={typeof sp.error === "string" ? sp.error : undefined} username={typeof sp.u === "string" ? sp.u : ""} />;
}
