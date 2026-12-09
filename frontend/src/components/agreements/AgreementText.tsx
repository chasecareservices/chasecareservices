/** Shows agreement wording: a first line in capitals is the title, numbered lines are headings. */
export function AgreementText({ body }: { body: string }) {
  const blocks = body.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  return (
    <div className="space-y-4 leading-relaxed text-ink">
      {blocks.map((b, i) => {
        const [first, ...rest] = b.split("\n");
        if (i === 0 && first === first.toUpperCase() && first.length < 80 && /[A-Z]/.test(first)) {
          return (
            <div key={i}>
              <h1 className="text-2xl font-bold text-brand-900">{first}</h1>
              {rest.length > 0 && <p className="mt-3 whitespace-pre-line">{rest.join("\n")}</p>}
            </div>
          );
        }
        if (/^\d+\.\s+\S/.test(first) && first.length < 100) {
          return (
            <section key={i}>
              <h2 className="font-bold text-brand-900">{first}</h2>
              {rest.length > 0 && <p className="mt-1 whitespace-pre-line">{rest.join("\n")}</p>}
            </section>
          );
        }
        return (
          <p key={i} className="whitespace-pre-line">
            {b}
          </p>
        );
      })}
    </div>
  );
}
