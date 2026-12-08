import { PGC_SHEET_FIELDS, PGC_SHEET_FOOTER, PGC_SHEET_NAME_RULE, PGC_SHEET_TITLE } from "@/lib/pgc-evidence";

type Filled = { [K in (typeof PGC_SHEET_FIELDS)[number]["key"]]: string };

/**
 * The one-page sheet for a professional conversation (/professional-growth-cycle-evidence).
 * Blank, it is printed and written on by hand: it has no input, no form and
 * sends nothing, so nothing about a child is ever typed into the page. Filled,
 * it shows the made-up example. `printId`: the copy the print stylesheet keeps.
 */
export default function PgcSheet({ filled, printId }: { filled?: Filled; printId?: string }) {
  return (
    <div
      id={printId}
      className="mx-auto w-full max-w-2xl rounded-2xl border border-clay-200 bg-white p-5 text-ink-900 shadow-sm sm:p-7 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none"
      data-testid={filled ? "pgc-sheet-example" : "pgc-sheet-blank"}
    >
      <p className="font-display text-xl font-bold leading-snug print:text-2xl">{PGC_SHEET_TITLE}</p>
      <p className="mt-1 text-sm font-semibold text-clay-700 print:text-ink-900">{PGC_SHEET_NAME_RULE}</p>
      <dl className="mt-4 space-y-4 print:mt-6 print:space-y-6">
        {PGC_SHEET_FIELDS.map((field) => (
          <div key={field.key} className="min-w-0 print:break-inside-avoid">
            <dt className="text-sm font-semibold text-ink-700">{field.label}</dt>
            {filled ? (
              <dd className="mt-1 border-b border-clay-200 pb-2 font-display text-base leading-relaxed text-ink-800">{filled[field.key]}</dd>
            ) : (
              <dd className="mt-1" aria-hidden="true">
                {Array.from({ length: field.lines }, (_, index) => (
                  <span key={index} className="block h-8 border-b border-ink-300 print:h-10" />
                ))}
              </dd>
            )}
          </div>
        ))}
      </dl>
      <p className="mt-5 text-xs leading-relaxed text-ink-500 print:mt-8">{PGC_SHEET_FOOTER}</p>
    </div>
  );
}
