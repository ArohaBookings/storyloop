import { notFound } from "next/navigation";
import { heldPageOn } from "@/lib/held-pages";
import { ogImage, OG_CONTENT_TYPE, OG_SIZE } from "@/lib/og-image";

// This page sets its own openGraph metadata, which blocks the layout's image: the card carries the page's own heading (RPS-1, 9 Dec 2026).
// P4 (10 Dec 2026): the card renderer draws "leader, in" with a wide gap after the comma (the r-comma pair in its font; other
// cards are unaffected), so the card says "how you write," as /professional-growth-cycle-evidence does, and has one space.
export const alt = "Show your leader how you write, in two minutes. For educators, a message to send your centre leader.";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function OpengraphImage() {
  if (!heldPageOn("show-your-leader")) notFound();
  return ogImage({ kicker: "For educators · takes two minutes", title: "Show your leader how you write, in two minutes." });
}
