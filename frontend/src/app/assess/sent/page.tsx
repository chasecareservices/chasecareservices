export const metadata = { title: "Assessment sent" };

export default function AssessmentSentPage() {
  return (
    <div role="status" className="rounded-2xl bg-green-50 p-6 text-green-900 ring-1 ring-green-200">
      <h1 className="text-2xl font-bold">Thank you, it has been sent</h1>
      <p className="mt-2">The office has the assessment and will review it. They will be in touch if anything needs changing. You can close this page.</p>
    </div>
  );
}
