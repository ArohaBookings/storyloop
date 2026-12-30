import type Stripe from "stripe";

type Thing = Record<string, unknown> & { id: string };

/** The few parts of Stripe that stopping a plan uses, in memory. Any other part of it is missing, so using one fails. */
export class MemoryStripe {
  /** What was done, in order: "cancel sub_1". Looking is not kept. */
  log: string[] = [];
  down = false;

  readonly customers: Thing[];
  readonly subscriptions: Thing[];
  readonly sessions: Thing[];

  constructor(customers: Thing[] = [], subscriptions: Thing[] = [], sessions: Thing[] = [], private readonly shared?: string[]) {
    [this.customers, this.subscriptions, this.sessions] = structuredClone([customers, subscriptions, sessions]);
  }

  private find(list: Thing[], id: string): Thing {
    if (this.down) throw Object.assign(new Error("Stripe is down"), { type: "StripeConnectionError" });
    const thing = list.find((one) => one.id === id);
    if (!thing) throw Object.assign(new Error(`No such thing: '${id}'`), { type: "StripeInvalidRequestError", code: "resource_missing" });
    return thing;
  }

  private did(what: string) {
    this.log.push(what);
    this.shared?.push(`stripe ${what}`);
  }

  readonly client = {
    customers: {
      retrieve: async (id: string) => this.find(this.customers, id),
      del: async (id: string) => {
        this.find(this.customers, id);
        this.did(`delete ${id}`);
        return { id, deleted: true };
      },
    },
    subscriptions: {
      retrieve: async (id: string) => this.find(this.subscriptions, id),
      list: async ({ customer, status }: { customer: string; status?: string }) => {
        this.find(this.customers, customer);
        return { data: this.subscriptions.filter((one) => one.customer === customer && (status === "all" || one.status !== "canceled")), has_more: false };
      },
      cancel: async (id: string, how: Record<string, unknown>) => {
        const plan = this.find(this.subscriptions, id);
        if (plan.status === "canceled") throw Object.assign(new Error("already canceled"), { code: "resource_missing" });
        if (how.invoice_now !== false || how.prorate !== false) throw new Error("A last bill would have been made");
        plan.status = "canceled";
        this.did(`cancel ${id}`);
        return plan;
      },
    },
    checkout: {
      sessions: {
        list: async ({ customer, status }: { customer: string; status?: string }) => ({ data: this.sessions.filter((one) => one.customer === customer && (!status || one.status === status)), has_more: false }),
        expire: async (id: string) => {
          this.find(this.sessions, id).status = "expired";
          this.did(`expire ${id}`);
        },
      },
    },
  } as unknown as Stripe;
}
