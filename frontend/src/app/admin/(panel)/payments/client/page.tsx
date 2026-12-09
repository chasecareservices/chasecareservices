import { redirect } from "next/navigation";

/** The "Open a client's account" picker submits here: forward to the client's page. */
export default async function ClientPicker({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  redirect(id && /^[0-9a-f-]{36}$/.test(id) ? `/admin/payments/client/${id}` : "/admin/payments");
}
