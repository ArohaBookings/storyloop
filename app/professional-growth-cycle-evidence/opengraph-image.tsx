import { notFound } from "next/navigation";
import { heldPageOn } from "@/lib/held-pages";
import { ogImage, OG_CONTENT_TYPE, OG_SIZE } from "@/lib/og-image";
import { PGC_H1_LEAD, PGC_H1_REST, PGC_SLUG } from "@/lib/pgc-evidence";

// This page sets its own openGraph metadata, which blocks the layout's image: the card carries the page's own heading (RPS-1, 9 Dec 2026).
export const alt = "Professional Growth Cycle evidence: the practice you already have. For kaiako in Aotearoa New Zealand.";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function OpengraphImage() {
  if (!heldPageOn(PGC_SLUG)) notFound();
  return ogImage({ kicker: "Professional Growth Cycle · Aotearoa New Zealand", title: `${PGC_H1_LEAD} ${PGC_H1_REST}` });
}
