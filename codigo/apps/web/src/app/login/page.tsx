import { redirect } from "next/navigation";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const params = await searchParams;
  const search = new URLSearchParams({ auth: "login" });
  if (params.error) search.set("error", params.error);
  if (params.notice) search.set("notice", params.notice);

  redirect(`/?${search.toString()}`);
}
