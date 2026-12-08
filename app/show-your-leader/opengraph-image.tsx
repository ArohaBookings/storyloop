import { notFound } from "next/navigation";
import { heldPageOn } from "@/lib/held-pages";
import { ogImage, OG_CONTENT_TYPE, OG_SIZE } from "@/lib/og-image";

// This page sets its own openGraph metadata, which blocks the layout's image: the card carries the page's own heading (RPS-1, 9 Dec 2026).
export const alt = "Show your leader, in two minutes. For educators, a message to send your centre leader.";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function OpengraphImage() {
  if (!heldPageOn("show-your-leader")) notFound();
  return ogImage({ kicker: "For educators · takes two minutes", title: "Show your leader, in two minutes." });
}
