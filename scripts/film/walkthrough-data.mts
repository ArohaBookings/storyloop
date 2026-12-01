// Prints the walkthrough film's data as JSON: the sample centre exactly as
// /sample-centre builds it (lib/sample-centre.ts over lib/sample-team.ts), with
// where each line of the checked story came from (lib/source-lines.ts), and the
// centre offer words (lib/centre-offer.ts). Run by render.mjs through tsx.
import { buildSampleCentre, SAMPLE_MONTH_DAYS } from "@/lib/sample-centre";
import { matchSources } from "@/lib/source-lines";
import { centreTrialWordsCapital } from "@/lib/centre-offer";

const at = new Date(process.argv[3] ?? Date.now());
const country = process.argv[2] === "AU" ? "AU" : "NZ";
const centre = buildSampleCentre(at, country);
if (!centre.story) throw new Error("the sample centre has no story to check");
const sources = matchSources({ note: centre.story.note, text: centre.story.text, kind: "story", childName: centre.story.childName });
process.stdout.write(JSON.stringify({ centre, monthDays: SAMPLE_MONTH_DAYS, sources, offer: centreTrialWordsCapital(at) }));
