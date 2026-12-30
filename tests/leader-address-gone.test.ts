import assert from "node:assert/strict";
import test from "node:test";
import { syncDeliveryStatus } from "../lib/email/delivery-sync";
import { MemorySupabase, type Row } from "./fixtures/memory-supabase";

/**
 * A leader's address leaves the email log as soon as nothing more will be sent to it (20261229_app_people.sql, 4). What the email
 * service tells us about that email comes later: a leader who calls it spam has to be left alone all the same.
 */
const NOW = new Date("2026-12-30T08:00:00.000Z");
const SEND = "7d3b1c52-0000-4000-8000-0000000000aa";
const EDUCATOR = "7d3b1c52-1111-4000-8000-000000000001";

async function hears(status: string, recipient: string | null) {
  const db = new MemorySupabase({ tables: {
    profiles: [{ id: EDUCATOR, email: "rewa@example.nz", marketing_unsubscribed_at: null }],
    leader_emails: [{ id: SEND, user_id: EDUCATOR, check_id: "c", set_id: null, recipient, recipient_hash: "the-mark-of-that-address", status: recipient ? "sent" : "opened" }],
    leader_stop_list: [], email_unsubscribes: [], page_events: [],
    email_events: [{ id: "e1", email_type: "leader_check", user_id: null, recipient, provider_message_id: "m1", delivery_status: "sent", metadata: { kind: "leader", send_id: SEND }, sent_at: "2026-12-29T08:00:00.000Z", opened_at: null, clicked_at: null }],
  } });
  db.elsewhere = (url) => (url.href === "https://api.resend.com/emails/m1" ? Response.json({ id: "m1", object: "email", last_event: status }) : null);
  const loud: unknown[] = [], was = console.error;
  console.error = (...words) => { loud.push(words); };
  const said = await syncDeliveryStatus({ now: NOW }).finally(() => { console.error = was; });
  return { db, said, loud };
}

test("a leader who reports it as spam is never written to again, though we no longer have the address", async () => {
  const { db, said, loud } = await hears("complained", null);
  assert.deepEqual(db.rows("leader_stop_list").map((one: Row) => one.recipient_hash), ["the-mark-of-that-address"]);
  assert.deepEqual([said.checked, said.updated, said.suppressed, loud], [1, 1, 1, []]);
  assert.deepEqual(db.rows("email_unsubscribes"), [], "there is no address to write down");
  assert.equal((db.rows("email_events")[0].metadata as Row).provider_status, "complained", "and it is not asked about again");
});

test("while the address is still here it goes on the list by name, as it always did, and the educator's own emails go on", async () => {
  const { db, loud } = await hears("complained", "leader@example.nz");
  assert.deepEqual(db.rows("email_unsubscribes").map((one: Row) => [one.email, one.user_id, one.reason]), [["leader@example.nz", null, "complained"]]);
  assert.deepEqual([db.rows("leader_emails")[0].status, db.rows("leader_emails")[0].recipient, db.rows("profiles")[0].marketing_unsubscribed_at, loud], ["bounced", null, null, []]);
});
