-- Every change the marketing MCP makes to a blog post keeps the row as it was
-- first (16 Dec 2026). app/api/mcp/marketing/route.ts writes here before it
-- edits, publishes, unpublishes or restores a post, so any change can be put
-- back with its restore_revision tool. No foreign key on purpose: a kept
-- version outlives a post deleted from admin. Reached only through the
-- service role.

create table if not exists public.blog_post_revisions (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null,
  slug text not null,
  reason text not null,
  snapshot jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists blog_post_revisions_slug_idx on public.blog_post_revisions (slug, created_at desc);

alter table public.blog_post_revisions enable row level security;
revoke all on table public.blog_post_revisions from anon, authenticated;
