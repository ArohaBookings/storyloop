import "next/dist/server/node-environment-baseline";
import { workAsyncStorage } from "next/dist/server/app-render/work-async-storage.external";
import { workUnitAsyncStorage } from "next/dist/server/app-render/work-unit-async-storage.external";
import { HeadersAdapter } from "next/dist/server/web/spec-extension/adapters/headers";
import { RequestCookies } from "next/dist/server/web/spec-extension/cookies";
import { NextRequest } from "next/server";

type Handler = (request: NextRequest) => Response | Promise<Response>;

/**
 * Calls a real route as Next does, so that cookies() and headers() work inside it and the route's own way of finding
 * out who is asking is what runs (29 Dec 2026). With `token`, it is the iPhone app asking.
 */
export async function call(handler: unknown, method: string, path: string, { body, token, headers = {} }: { body?: unknown; token?: string; headers?: Record<string, string> } = {}) {
  const sent = new Headers({ "content-type": "application/json", "x-storyloop-app": "ios", ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers });
  const request = new NextRequest(`https://storyloop.space${path}`, { method, headers: sent, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const cookies = new RequestCookies(sent);
  const scope = { type: "request", phase: "action", headers: HeadersAdapter.seal(sent), cookies, userspaceMutableCookies: cookies } as never;
  const response = await workAsyncStorage.run({ route: path } as never, () => workUnitAsyncStorage.run(scope, async () => (handler as Handler)(request)));
  return { status: response.status, body: (await response.json().catch(() => null)) as Record<string, any> | null, headers: response.headers };
}
