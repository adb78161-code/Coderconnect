-- CoderConnect V1 schema. Run once in Supabase: SQL Editor > New query > Run.

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique not null check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text,
  bio text default '',
  skills text[] default '{}',
  github_username text,
  is_anonymous boolean default false,
  anon_alias text,
  share_location boolean default false,
  lat double precision,  -- coarse (rounded client-side to ~1 km)
  lng double precision,
  created_at timestamptz default now()
);

create table friendships (
  id bigint generated always as identity primary key,
  requester uuid not null references profiles on delete cascade,
  addressee uuid not null references profiles on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted')),
  created_at timestamptz default now(),
  unique (requester, addressee),
  check (requester <> addressee)
);

create table messages (
  id bigint generated always as identity primary key,
  sender uuid not null references profiles on delete cascade,
  recipient uuid not null references profiles on delete cascade,
  body text not null check (length(body) between 1 and 2000),
  created_at timestamptz default now()
);

create table communities (
  id bigint generated always as identity primary key,
  name text unique not null check (length(name) between 3 and 40),
  description text default '',
  created_by uuid not null references profiles on delete cascade,
  created_at timestamptz default now()
);

create table community_members (
  community_id bigint references communities on delete cascade,
  user_id uuid references profiles on delete cascade,
  primary key (community_id, user_id)
);

create table community_posts (
  id bigint generated always as identity primary key,
  community_id bigint not null references communities on delete cascade,
  author uuid not null references profiles on delete cascade,
  body text not null check (length(body) between 1 and 2000),
  created_at timestamptz default now()
);

-- Public view: anonymous profiles only expose an alias, never username/GitHub/location.
create view public_profiles as
select id,
  case when is_anonymous then coalesce(anon_alias, 'Anonymous dev')
       else coalesce(display_name, username) end as name,
  case when is_anonymous then null else username end as username,
  bio, skills,
  case when is_anonymous then null else github_username end as github_username,
  is_anonymous
from profiles;

-- Location search: only people who opted in; returns distance, never coordinates.
create function nearby(p_lat double precision, p_lng double precision, p_radius_km double precision default 50)
returns table (id uuid, name text, username text, bio text, skills text[],
               github_username text, is_anonymous boolean, distance_km numeric)
language sql security definer set search_path = public as $$
  with d as (
    select p.*, 6371 * acos(least(1, greatest(-1,
      cos(radians(p_lat)) * cos(radians(p.lat)) * cos(radians(p.lng) - radians(p_lng))
      + sin(radians(p_lat)) * sin(radians(p.lat))))) as km
    from profiles p
    where p.share_location and p.lat is not null and p.id <> auth.uid()
  )
  select d.id,
    case when d.is_anonymous then coalesce(d.anon_alias, 'Anonymous dev') else coalesce(d.display_name, d.username) end,
    case when d.is_anonymous then null else d.username end,
    d.bio, d.skills,
    case when d.is_anonymous then null else d.github_username end,
    d.is_anonymous, round(d.km::numeric, 0)
  from d where d.km <= p_radius_km order by d.km limit 50;
$$;

create function are_friends(a uuid, b uuid) returns boolean
language sql security definer set search_path = public stable as $$
  select exists (select 1 from friendships where status = 'accepted'
    and ((requester = a and addressee = b) or (requester = b and addressee = a)));
$$;

create function is_member(c bigint, u uuid) returns boolean
language sql security definer set search_path = public stable as $$
  select exists (select 1 from community_members where community_id = c and user_id = u);
$$;

-- Row level security
alter table profiles enable row level security;
alter table friendships enable row level security;
alter table messages enable row level security;
alter table communities enable row level security;
alter table community_members enable row level security;
alter table community_posts enable row level security;

create policy "own profile read" on profiles for select using (id = auth.uid());
create policy "own profile insert" on profiles for insert with check (id = auth.uid());
create policy "own profile update" on profiles for update using (id = auth.uid());

create policy "friendships read" on friendships for select using (auth.uid() in (requester, addressee));
create policy "friendships request" on friendships for insert with check (requester = auth.uid() and status = 'pending');
create policy "friendships accept" on friendships for update using (addressee = auth.uid());
create policy "friendships remove" on friendships for delete using (auth.uid() in (requester, addressee));

create policy "messages read" on messages for select using (auth.uid() in (sender, recipient));
create policy "messages send" on messages for insert with check (sender = auth.uid() and are_friends(sender, recipient));

create policy "communities read" on communities for select using (auth.uid() is not null);
create policy "communities create" on communities for insert with check (created_by = auth.uid());
create policy "members read" on community_members for select using (auth.uid() is not null);
create policy "members join" on community_members for insert with check (user_id = auth.uid());
create policy "members leave" on community_members for delete using (user_id = auth.uid());
create policy "posts read" on community_posts for select using (is_member(community_id, auth.uid()));
create policy "posts write" on community_posts for insert with check (author = auth.uid() and is_member(community_id, auth.uid()));

grant select on public_profiles to authenticated;
grant execute on function nearby to authenticated;

-- Realtime
alter publication supabase_realtime add table messages, community_posts, friendships;
