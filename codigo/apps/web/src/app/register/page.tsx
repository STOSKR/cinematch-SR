import { redirect } from "next/navigation";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const search = new URLSearchParams({ auth: "register" });
  if (params.error) search.set("error", params.error);

  redirect(`/?${search.toString()}`);
}
