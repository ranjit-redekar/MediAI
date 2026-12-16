-- Only trusted provisioning can create a profile or attach a verified account.
create table public.patients (
  workspace_id uuid not null references public.workspaces on delete cascade,
  id uuid not null default gen_random_uuid(),
  full_name text not null check (btrim(full_name) <> ''),
  primary key (workspace_id, id)
);

create table public.patient_accounts (
  workspace_id uuid not null,
  user_id uuid not null,
  patient_id uuid not null,
  primary key (workspace_id, user_id),
  unique (workspace_id, patient_id),
  foreign key (workspace_id, user_id) references public.workspace_members on delete cascade,
  foreign key (workspace_id, patient_id) references public.patients on delete cascade
);

alter table public.patients enable row level security;
alter table public.patient_accounts enable row level security;
revoke all on public.patients, public.patient_accounts from public, anon, authenticated;
grant select on public.patients, public.patient_accounts to authenticated;
grant select, insert, update, delete on public.patients, public.patient_accounts to service_role;

create function private.is_staff(ws uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspace_members
    where workspace_id = ws and user_id = (select auth.uid()) and role <> 'patient'
  );
$$;
revoke all on function private.is_staff(uuid) from public;
grant execute on function private.is_staff(uuid) to authenticated;

alter policy "members read their colleagues" on public.workspace_members
  using (user_id = (select auth.uid()) or (role <> 'patient' and private.is_staff(workspace_id)));
alter policy "members read their drafts" on public.ai_actions
  using (private.is_staff(workspace_id));
alter policy "members read the decision log" on public.ai_action_log
  using (private.is_staff(workspace_id));

create policy "patients read their own link" on public.patient_accounts
  for select to authenticated using (
    user_id = (select auth.uid()) and exists (
      select 1 from public.workspace_members m
      where m.workspace_id = patient_accounts.workspace_id
        and m.user_id = patient_accounts.user_id and m.role = 'patient'
    )
  );

create policy "patients read their linked profile" on public.patients
  for select to authenticated using (
    exists (
      select 1 from public.patient_accounts a
      where a.workspace_id = patients.workspace_id and a.patient_id = patients.id
        and a.user_id = (select auth.uid())
    )
  );
