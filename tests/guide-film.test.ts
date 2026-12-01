import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  GUIDE_FILMS,
  NO_FILM_SLUGS,
  eventVariant,
  filmCurrent,
  sampleFilmVariant,
  SAMPLE_FILM_SLUGS,
  WALKTHROUGH_PATHS,
  guideFilmFile,
  guideFilmPoster,
  pageFilm,
  type GuideFilmCode,
} from "../lib/guide-film";
import { FILM_SURFACES, sanitizeEventMetadata } from "../lib/analytics/events";

const root = path.resolve(__dirname, "..");
const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8");
const codes = Object.keys(GUIDE_FILMS) as GuideFilmCode[];

/** An MP4's length in seconds, from its movie header (mvhd). */
function mp4Seconds(file: string) {
  const buf = fs.readFileSync(file);
  const at = buf.indexOf("mvhd");
  assert.ok(at > 0, `${file} has no movie header`);
  const version = buf[at + 4];
  const timescale = version === 1 ? buf.readUInt32BE(at + 4 + 4 + 16) : buf.readUInt32BE(at + 4 + 4 + 8);
  const duration = version === 1 ? Number(buf.readBigUInt64BE(at + 4 + 4 + 20)) : buf.readUInt32BE(at + 4 + 4 + 12);
  return duration / timescale;
}

test("GuideFilm only points at files that exist, at the length it says, in budget", () => {
  for (const code of codes) {
    const film = GUIDE_FILMS[code];
    assert.equal(film.code, code);
    for (const variant of film.variants) {
      for (const small of [false, true]) {
        const file = path.join(root, "public", guideFilmFile(code, variant, small));
        assert.ok(fs.existsSync(file), `${file} exists`);
        assert.ok(Math.abs(mp4Seconds(file) - film.seconds) < 0.1, `${file}: ${film.seconds} s`);
        const kb = fs.statSync(file).size / 1024;
        // Full files under about 3.5 MB, small ones under 2 MB; the short loops lighter still.
        const limit = small ? 2048 : film.seconds <= 12 ? 2048 : 3584;
        assert.ok(kb < limit, `${file}: ${Math.round(kb)} KB, over ${limit} KB`);
      }
      const poster = path.join(root, "public", guideFilmPoster(code, variant));
      assert.ok(fs.existsSync(poster), `${poster} exists`);
      assert.ok(fs.statSync(poster).size < 150 * 1024, `${poster} is under 150 KB`);
    }
  }
});

test("a page gets at most one film, and the home page none of these", () => {
  for (const slug of SAMPLE_FILM_SLUGS) assert.equal(pageFilm(`/${slug}`), "sample");
  for (const slug of NO_FILM_SLUGS) assert.equal(pageFilm(`/${slug}`), null);
  const before = new Date("2026-12-03T10:00:00+13:00");
  for (const p of WALKTHROUGH_PATHS) assert.equal(pageFilm(p, before), "walkthrough");
  assert.equal(pageFilm("/for-centres/", before), "walkthrough");
  assert.equal(pageFilm("/sample-centre?country=au", before), "walkthrough");
  assert.equal(pageFilm("/observation-methods-early-childhood"), "note");
  assert.equal(pageFilm("/blog/how-to-write-a-learning-story"), "note");
  assert.equal(pageFilm("/"), null);
  assert.equal(pageFilm(null), null);

  // Each slot shows its film only when pageFilm names it, so no page can show two.
  const slots: Array<[string, GuideFilmCode]> = [];
  for (const file of ["components/marketing/GuideProof.tsx", "app/[slug]/page.tsx", "components/sample-centre/SampleCentreParts.tsx"]) {
    for (const m of read(file).matchAll(/<GuideFilm film="(\w+)"/g)) slots.push([file, m[1] as GuideFilmCode]);
  }
  assert.deepEqual(slots.map(([, code]) => code).sort(), ["note", "sample", "walkthrough", "walkthrough"]);
  const component = read("components/marketing/GuideFilm.tsx");
  assert.match(component, /const show = pageFilm\(pathname\) === film && current;/);
  assert.match(component, /if \(!show\) return null;/);
});

test("the statement film follows the transition drafters, and skips the summary ones", () => {
  const page = read("app/[slug]/page.tsx");
  const block = page.slice(page.indexOf("const TRANSITION_DEMOS"), page.indexOf("\n};", page.indexOf("const TRANSITION_DEMOS")));
  const entries = [...block.matchAll(/^ {2}"([a-z0-9-]+)": \{[\s\S]*?mode: "(\w+)"/gm)].map((m) => [m[1], m[2]] as const);
  assert.ok(entries.length >= 7, "read the statement guides");
  for (const [slug, mode] of entries) {
    if (mode === "transition") assert.ok(SAMPLE_FILM_SLUGS.has(slug), `${slug}: transition drafter shows the sample film`);
    else assert.ok(NO_FILM_SLUGS.has(slug), `${slug}: summary drafter shows no film`);
  }
  assert.equal(SAMPLE_FILM_SLUGS.size + NO_FILM_SLUGS.size, entries.length);
});

test("nothing loads before play: the still is lazy, the film has no source until asked", () => {
  const component = read("components/marketing/GuideFilm.tsx");
  assert.match(component, /useState<string \| null>\(null\)/, "no source on first render");
  assert.match(component, /loading="lazy"/);
  assert.match(component, /preload="none"/);
  assert.match(component, /window\.innerWidth < 700/, "small file on a phone");
  assert.match(component, /prefers-reduced-motion: reduce/);
  assert.match(component, /threshold: 0\.5/, "half on screen on a computer");
  assert.match(component, /innerWidth < 1024\) return/, "never by itself on a phone or tablet");
});

test("film events carry the surface, and the words are plain", () => {
  for (const surface of ["guide", "statement", "centre"] as const) {
    assert.ok((FILM_SURFACES as readonly string[]).includes(surface));
    for (const code of codes) {
      for (const name of ["film_play", "film_complete"] as const) {
        assert.deepEqual(sanitizeEventMetadata(name, { variant: "nz", film: code, surface }), { variant: "nz", film: code, surface });
      }
    }
  }
  for (const film of Object.values(GUIDE_FILMS)) {
    for (const text of [film.caption, film.description]) {
      assert.ok(!/[—–]/.test(text), `no em dash: ${text}`);
      assert.ok(!/\b(storypark|educa|chatgpt|copilot|gemini|claude|kindyhub|xplor)\b/i.test(text), `sells StoryLoop only: ${text}`);
      assert.ok(!/\$\s?\d/.test(text), `no price: ${text}`);
    }
  }
});

test("the walkthrough goes quiet when its offer line stops being true", () => {
  // Its end card says "Free until 31 January" (the offer for centres that start in 2026).
  assert.equal(filmCurrent("walkthrough", new Date("2026-12-31T23:00:00+13:00")), true);
  assert.equal(filmCurrent("walkthrough", new Date("2027-01-01T00:00:01+13:00")), false);
  assert.equal(pageFilm("/for-centres", new Date("2027-01-02T09:00:00+13:00")), null);
  assert.equal(filmCurrent("sample", new Date("2030-01-01")), true, "the statement film says nothing dated");
  assert.equal(filmCurrent("note", new Date("2030-01-01")), true);
  const component = read("components/marketing/GuideFilm.tsx");
  assert.match(component, /if \(!filmCurrent\(film\)\) setCurrent\(false\);/, "checked again in the browser, after a page built earlier");
});

test("the statement film speaks the drafter's curriculum, and events keep nz or au", () => {
  assert.equal(sampleFilmVariant("EYLF"), "au");
  assert.equal(sampleFilmVariant("TW"), "nz");
  assert.equal(sampleFilmVariant("VEYLDF"), "vic");
  assert.equal(sampleFilmVariant("QKLG"), "qld");
  assert.equal(eventVariant("vic"), "au");
  assert.equal(eventVariant("qld"), "au");
  assert.equal(eventVariant("nz"), "nz");
  assert.match(read("app/[slug]/page.tsx"), /variant=\{sampleFilmVariant\(TRANSITION_DEMOS\[page\.slug\]\.framework\)\}/);
});
