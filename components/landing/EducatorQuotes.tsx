import { EDUCATOR_QUOTES } from "@/lib/educator-quotes";

/**
 * An educator's own words, with her role and no name (lib/educator-quotes.ts
 * says what may go in and why there are no stars). Renders nothing if the list
 * is ever emptied.
 */
export default function EducatorQuotes({ className = "" }: { className?: string }) {
  if (EDUCATOR_QUOTES.length === 0) return null;
  return (
    <section aria-label="What educators say" className={`px-4 pb-8 pt-2 ${className}`} data-testid="educator-quotes">
      <div className="mx-auto grid w-full max-w-md min-w-0 gap-3">
        {EDUCATOR_QUOTES.map((quote) => (
          <figure key={quote.id} className="min-w-0 rounded-2xl border border-clay-100 bg-white p-4 shadow-soft">
            <blockquote className="story-safe text-base leading-relaxed text-ink-800">&ldquo;{quote.words}&rdquo;</blockquote>
            <figcaption className="mt-2 text-xs text-ink-600" data-testid="educator-quote-role">{quote.role}</figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
