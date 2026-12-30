/**
 * A pretend OpenAI on this machine (29 December 2026), for the few tests that
 * need to see what is really sent to it: the real library talks to it, so a
 * recording or a prompt is seen exactly as OpenAI would get it. Costs nothing
 * and reaches nothing.
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

export type Asked = { path: string; body: any };

export async function pretendOpenAI(reply: (asked: Asked, count: number) => { status?: number; json: unknown }) {
  const asked: Asked[] = [];
  const server = createServer(async (request, response) => {
    const parts: Buffer[] = [];
    for await (const part of request) parts.push(part as Buffer);
    const raw = Buffer.concat(parts);
    const type = request.headers["content-type"] ?? "";
    const body = type.includes("json")
      ? JSON.parse(raw.toString("utf8"))
      : Object.fromEntries(await Promise.all([...(await new Response(raw, { headers: { "content-type": type } }).formData())].map(async ([key, value]) => [key, typeof value === "string" ? value : { name: value.name, type: value.type, sound: await value.text() }])));
    const one = { path: request.url ?? "", body };
    asked.push(one);
    const { status = 200, json } = reply(one, asked.length);
    response.writeHead(status, { "content-type": "application/json" });
    response.end(JSON.stringify(json));
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  process.env.OPENAI_API_KEY = "pretend-key";
  process.env.OPENAI_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
  return {
    asked,
    close: () => { delete process.env.OPENAI_API_KEY; delete process.env.OPENAI_BASE_URL; server.closeAllConnections(); server.close(); },
  };
}
