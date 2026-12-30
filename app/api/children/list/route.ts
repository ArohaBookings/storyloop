import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { sanitiseShortText } from "@/lib/children";
import { fold, sameName, spokenName } from "@/lib/child-names";
import { CLASS_LIST_MAX } from "@/lib/class-list";
import { nameFrom } from "@/lib/app/children";

const MOST_CHILDREN = 100; // the same as one at a time (app/api/children/route.ts)

/**
 * A pasted class list, saved (23 December 2026). First names only: the page
 * takes everything else out before it is sent (lib/class-list.ts), and a name
 * with more than a first name and one letter is cut here too. Children this
 * account already has are passed over, never doubled.
 *
 * `whole` (the iPhone app, 30 December 2026): the names are off their own stories, so each is saved as it stands there.
 * "Mia" is not Mia T: they were asked about her by name.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in to save your class list" }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const asked = Array.isArray(body.names) ? body.names.slice(0, CLASS_LIST_MAX) : [];
  const names: string[] = [];
  const whole = body.whole === true;
  for (const raw of asked) {
    if (whole) {
      const name = nameFrom(raw);
      if (/\p{L}/u.test(name) && !names.some((one) => sameName(one, name))) names.push(name);
      continue;
    }
    const text = sanitiseShortText(raw, 40).replace(/\s+/g, " ");
    const first = spokenName(text);
    const letter = /^\s\p{L}$/u.test(text.slice(first.length)) ? text.slice(first.length) : "";
    const name = `${first}${letter}`;
    if (first.length >= 2 && /^[\p{L}\p{M}'’ʻʼ` -]+$/u.test(name) && !names.some((one) => sameName(one, name))) names.push(name);
  }
  if (names.length === 0) return NextResponse.json({ error: "There were no first names to save" }, { status: 400 });

  const { data: have, error: readError } = await supabase.from("child_profiles").select("name").eq("user_id", user.id).limit(MOST_CHILDREN + 100);
  if (readError) return NextResponse.json({ error: "Could not save your class list" }, { status: 500 });
  const already = (name: string) => (have ?? []).some((row) => sameName(row.name, name) || (!whole && name === spokenName(name) && fold(spokenName(row.name)) === fold(name)));
  const fresh = names.filter((name) => !already(name));
  const space = Math.max(0, MOST_CHILDREN - (have?.length ?? 0));
  const adding = fresh.slice(0, space);
  if (fresh.length > 0 && adding.length === 0) return NextResponse.json({ error: `You already have ${MOST_CHILDREN} children saved, which is the most one account can hold` }, { status: 400 });
  if (adding.length > 0) {
    const now = new Date().toISOString();
    const { error } = await supabase.from("child_profiles").insert(adding.map((name) => ({ user_id: user.id, name, updated_at: now })));
    if (error) return NextResponse.json({ error: "Could not save your class list" }, { status: 500 });
  }
  return NextResponse.json({ saved: adding.length, already: names.length - fresh.length, noRoom: fresh.length - adding.length }, { status: 201 });
}
