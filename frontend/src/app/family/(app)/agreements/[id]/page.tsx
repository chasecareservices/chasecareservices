import Link from "next/link";
import { notFound } from "next/navigation";
import { signAgreement } from "@/app/family/agreement-actions";
import { AgreementSign } from "@/components/agreements/AgreementSign";
import { AgreementText } from "@/components/agreements/AgreementText";
import { longDate } from "@/lib/agreements";
import { requireFamily } from "@/lib/family/session";

export const metadata = { title: "Care agreement" };

export default async function FamilyAgreementPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ signed?: string }> }) {
  const [{ id }, { signed }, family] = await Promise.all([params, searchParams, requireFamily()]);
  const { data: a } = await family.supabase
    .from("service_agreements")
    .select("id, title, body, status, signed_at, signer_name, signature, client:care_clients(full_name)")
    .eq("id", id)
    .maybeSingle();
  if (!a) notFound();

  return (
    <div>
      <Link href="/family" className="text-sm font-semibold text-brand-700 hover:underline print:hidden">
        ← Home
      </Link>
      {signed && (
        <p role="status" className="mt-4 rounded-2xl bg-green-50 p-4 text-green-900 ring-1 ring-green-200 print:hidden">
          Thank you. Your agreement is signed and the office has been told. You can come back here to read it at any time.
        </p>
      )}
      <article className="mt-4 rounded-2xl bg-white p-5 ring-1 ring-brand-100 sm:p-8 print:p-0 print:ring-0">
        <AgreementText body={a.body} />
        {a.status === "signed" && a.signature && (
          <figure className="mt-8 border-t border-gray-200 pt-6">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={a.signature} alt={`Signature of ${a.signer_name}`} className="h-24 w-64 object-contain" />
            <figcaption className="mt-1 text-sm text-muted">
              Signed by {a.signer_name} on {a.signed_at ? longDate(a.signed_at) : ""}
            </figcaption>
          </figure>
        )}
      </article>
      {a.status === "sent" ? (
        <AgreementSign id={a.id} defaultName={family.displayName} sign={signAgreement} />
      ) : (
        a.status === "signed" && (
          <p className="mt-4 text-sm text-muted print:hidden">To keep a copy, use your browser&apos;s Print or Share → Save as PDF.</p>
        )
      )}
    </div>
  );
}
