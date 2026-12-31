create table public.blocked_slots (
  especialista text not null
    check (especialista in ('Especialista 1', 'Especialista 2', 'Especialista 3')),
  fecha date not null,
  hora smallint not null check (hora between 0 and 23),
  created_at timestamptz not null default now(),
  primary key (especialista, fecha, hora)
);

alter table public.blocked_slots enable row level security;
grant select on public.blocked_slots to anon, authenticated;
grant insert, delete on public.blocked_slots to authenticated;

create policy "public can read blocked slots"
on public.blocked_slots for select to anon, authenticated
using (true);

create policy "owner can block slots"
on public.blocked_slots for insert to authenticated
with check ((auth.jwt() ->> 'email') = 'miespacio@gmail.com');

create policy "owner can release slots"
on public.blocked_slots for delete to authenticated
using ((auth.jwt() ->> 'email') = 'miespacio@gmail.com');

alter publication supabase_realtime add table public.blocked_slots;
