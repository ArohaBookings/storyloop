import { buildSampleCentre } from "@/lib/sample-centre";

/**
 * A finished, made-up internal evaluation for the first screen of
 * /ero-internal-evaluation (8 Dec 2026). Two real leaders left that page after
 * 4 and 7 seconds: it opened on an explanation, not on the thing they came to
 * see. This is one evaluation a leader reads in ten seconds: the question, the
 * evidence, what was noticed and the next step.
 *
 * Built from the sample centre's own made-up numbers (lib/sample-centre.ts),
 * worked out the same way on the same day, so it always agrees with
 * /sample-centre. Nothing here is a real centre, child or educator. Pure.
 */
export type EroExample = {
  question: string;
  evidence: string;
  noticed: string;
  nextStep: string;
};

export function eroInternalEvaluationExample(now: Date = new Date()): EroExample {
  const centre = buildSampleCentre(now, "NZ");
  const byRoom = centre.rooms.map((room) => `${room.name} ${room.stories}`).join(", ");
  const withStory = centre.rooms.reduce((sum, room) => sum + room.withStory, 0);
  const missed = centre.withoutStory[0] ?? null;
  const missedRoom = missed ? centre.rooms.find((room) => room.name === missed.room) : null;
  const writers = [...new Set(centre.rooms.flatMap((room) => room.educators))];
  const nextWriter = missedRoom?.educators.at(-1) ?? writers.at(-1) ?? "One kaiako";

  return {
    question: "Is every child in our centre seen in our learning stories?",
    evidence: `${centre.storiesThisMonth} stories in the last 30 days (${byRoom}). ${withStory} of ${centre.children} children have at least one.`,
    noticed: missed
      ? `${missed.name} in ${missed.room} has no story this month, and every story was written by ${joinNames(writers)}.`
      : `Every child has a story this month, and every story was written by ${joinNames(writers)}.`,
    nextStep: missed
      ? `${nextWriter} watches ${missed.name}'s play this fortnight and writes one story. In four weeks we read the room's stories together again.`
      : "Each kaiako reads one story by a colleague this fortnight. In four weeks we look at who is seen least.",
  };
}

function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "one kaiako";
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
