import words from "@/lib/app/legal-words.json";

/**
 * The terms and the privacy policy of the iPhone app, at an address anybody can open (30 Dec 2026): Apple asks for one
 * for each. The words are the app's own, not the website's. The app makes the file (tools/legal-words.mjs in its folder),
 * so a sentence is changed there and never here. No menu, no footer, no counting and no link: Apple does not allow a way
 * from here to a page that sells.
 */
export default function AppWords({ page }: { page: "terms" | "privacy" }) {
  const { title, dated, parts } = words[page];
  return (
    <main className="min-h-screen bg-paper py-12 sm:py-16">
      <div className="reading-shell">
        <h1 className="font-display text-4xl sm:text-5xl font-bold text-ink-900 mb-3">{title}</h1>
        <p className="text-ink-700">For the StoryLoop app on iPhone and iPad.</p>
        <p className="text-sm text-ink-500 mb-10">{dated}</p>
        <div className="space-y-7">
          {parts.map((part) => (
            <section key={part.title}>
              <h2 className="font-display text-xl font-bold text-ink-900 mb-2">{part.title}</h2>
              <p className="text-ink-700 leading-relaxed">{part.text}</p>
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
