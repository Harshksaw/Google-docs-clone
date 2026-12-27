create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  email text not null unique
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null default 'Untitled document' check (char_length(title) between 1 and 200),
  content text not null default '' check (char_length(content) <= 1000000),
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references public.profiles (id) on delete set null
);
create index on public.documents (owner_id);

create table public.shares (
  document_id uuid not null references public.documents (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('viewer', 'editor')),
  created_at timestamptz not null default now(),
  primary key (document_id, user_id)
);
create index on public.shares (user_id);

-- Helpers live outside the exposed "public" schema. They are SECURITY DEFINER
-- so that policies on documents and shares do not call each other in a loop.
create schema private;
grant usage on schema private to authenticated;

create function private.document_role(doc uuid) returns text
language sql stable security definer set search_path = '' as $$
  select 'owner' from public.documents where id = doc and owner_id = (select auth.uid())
  union all
  select role from public.shares where document_id = doc and user_id = (select auth.uid())
  limit 1
$$;

create function private.shares_a_document_with(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.documents d
    left join public.shares mine on mine.document_id = d.id and mine.user_id = (select auth.uid())
    left join public.shares theirs on theirs.document_id = d.id and theirs.user_id = other
    where (d.owner_id = (select auth.uid()) or mine.user_id is not null)
      and (d.owner_id = other or theirs.user_id is not null or d.updated_by = other)
  )
$$;

-- Every new account gets a profile.
create function private.create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name, email)
  values (
    new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'name'), ''), split_part(new.email, '@', 1)), 100),
    lower(new.email)
  );
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.create_profile();

-- The database, not the client, sets version, time and author.
create function private.touch_document() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.version := old.version + (new.content is distinct from old.content)::int;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;
create trigger touch_document before update of title, content on public.documents
  for each row execute function private.touch_document();

alter table public.profiles enable row level security;
alter table public.documents enable row level security;
alter table public.shares enable row level security;

-- Grant only what the app needs. Column grants stop clients changing owner or version.
revoke all on public.profiles, public.documents, public.shares from anon, authenticated;
grant select on public.profiles, public.documents, public.shares to authenticated;
grant insert (title, content), update (title, content), delete on public.documents to authenticated;
grant delete on public.shares to authenticated;

create policy "see yourself and people you share documents with" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or private.shares_a_document_with(id));

-- owner_id is tested directly so that INSERT ... RETURNING works.
create policy "read owned and shared documents" on public.documents
  for select to authenticated
  using (owner_id = (select auth.uid()) or private.document_role(id) is not null);
create policy "create your own documents" on public.documents
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "owners and editors edit" on public.documents
  for update to authenticated
  using (owner_id = (select auth.uid()) or private.document_role(id) = 'editor');
create policy "owners delete" on public.documents
  for delete to authenticated using (owner_id = (select auth.uid()));

create policy "owners see all shares, others see their own" on public.shares
  for select to authenticated
  using (user_id = (select auth.uid()) or private.document_role(document_id) = 'owner');
create policy "owners remove access" on public.shares
  for delete to authenticated using (private.document_role(document_id) = 'owner');

-- The only way to grant access. A function, because the owner cannot read a stranger's profile.
create function public.share_document(doc uuid, share_email text, share_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  if private.document_role(doc) is distinct from 'owner' then raise exception 'not_owner'; end if;
  select id into target from public.profiles where email = lower(trim(share_email));
  if target is null then raise exception 'unknown_user'; end if;
  if target = auth.uid() then raise exception 'already_owner'; end if;
  insert into public.shares (document_id, user_id, role) values (doc, target, share_role)
  on conflict (document_id, user_id) do update set role = excluded.role;
end $$;

revoke execute on all functions in schema private from public, anon;
grant execute on function private.document_role, private.shares_a_document_with to authenticated;
revoke execute on function public.share_document from public, anon;
grant execute on function public.share_document to authenticated;
