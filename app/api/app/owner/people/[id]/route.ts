import { refuse } from "@/lib/app/answers";
import { jsonBody } from "@/lib/app/json-body";
import { readOwnerPerson, reopenPerson } from "@/lib/app/owner-people";
import { runOpen } from "@/lib/app/run";

type Context = { params: Promise<{ id: string }> };

/** One person, for the owner: what they pay, when they wrote and what they did. */
export const GET = (_request: Request, { params }: Context) => runOpen("owner person", async () => readOwnerPerson(undefined, (await params).id));

/** { do: "open" }: a closed account is opened again. */
export const POST = (request: Request, { params }: Context) => runOpen("owner person change", async () => {
  const { id } = await params;
  return (await jsonBody(request))?.do === "open" ? reopenPerson(undefined, id) : refuse(400, "invalid", "That cannot be done from here.");
});
