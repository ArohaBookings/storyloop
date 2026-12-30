import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import Link from "next/link";

/**
 * One of our own pages as the iPhone app opens it (29 Dec 2026): the words of its
 * <main> and nothing around them. No menu, no footer, no counting, and no link on
 * to a page that sells, which Apple does not allow.
 *
 * The page itself is read, not a copy of its words, so the two can never say
 * different things.
 */
export default function PlainCopy({ page, children }: { page: ReactElement<{ children?: ReactNode }>; children: ReactNode }) {
  const main = Children.toArray(page.props.children).find((child): child is ReactElement<{ children?: ReactNode }> => isValidElement(child) && child.type === "main");
  if (!main) throw new Error("This page has no <main> to copy.");
  return (
    <main className="min-h-screen bg-paper py-8">
      {withoutLinks(main.props.children)}
      <section className="reading-shell mt-7">
        <h2 className="font-display text-xl font-bold text-ink-900 mb-2">The iPhone app</h2>
        <div className="space-y-3 text-ink-700 leading-relaxed">{children}</div>
      </section>
    </main>
  );
}

function withoutLinks(node: ReactNode): ReactNode {
  return Children.map(node, (child) => {
    if (!isValidElement<{ children?: ReactNode }>(child)) return child;
    if (child.type === Link || child.type === "a") return null;
    return child.props.children === undefined ? child : cloneElement(child, undefined, withoutLinks(child.props.children));
  });
}
