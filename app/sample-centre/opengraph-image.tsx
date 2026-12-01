import { notFound } from "next/navigation";
import { heldPageOn } from "@/lib/held-pages";
import { ogImage, OG_CONTENT_TYPE, OG_SIZE } from "@/lib/og-image";

// This page sets its own openGraph metadata, which blocks the layout's image: the card carries the page's own heading (F14, 3 Dec 2026).
export const alt = "A sample centre on StoryLoop. Look around as its leader, no account needed.";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function OpengraphImage() {
  if (!heldPageOn("sample-centre")) notFound();
  return ogImage({ kicker: "For centre leaders · no account needed", title: "A sample centre. Look around as its leader." });
}
