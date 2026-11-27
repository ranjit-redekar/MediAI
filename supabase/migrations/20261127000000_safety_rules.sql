-- Safety rules: decisions follow a state order, admins can remove access, and
-- the plan is set by the database rather than the sign-up form.

-- Decisions: a draft is decided once, from pending. Undo (back to pending) is
-- for the person who decided, shortly after, to catch a misclick; anything
-- later is a new decision someone has to own, not a silent reversal.
create or replace function public.decide_action(
  action_id uuid,
  decision public.ai_action_status,
  final_detail text default null
) returns public.ai_actions
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  act public.ai_actions;
  member public.workspace_members;
begin
  select * into act from public.ai_actions where id = action_id for update;
  if not found then
    raise exception 'draft not found' using errcode = 'P0002';
  end if;

  select * into member from public.workspace_members
  where workspace_id = act.workspace_id and user_id = uid;
  -- Same answer for "not yours" and "doesn't exist": no probing other hospitals.
  if not found then
    raise exception 'draft not found' using errcode = 'P0002';
  end if;

  if not private.can_decide(member.role, act.kind) then
    raise exception 'a % cannot decide a % draft', member.role, act.kind using errcode = '42501';
  end if;

  if decision = 'pending' then
    if act.status = 'pending' then
      raise exception 'this draft is still waiting for a decision' using errcode = 'P0001';
    end if;
    if act.decided_by is distinct from uid or act.decided_at < now() - interval '10 minutes' then
      raise exception 'only % can undo this, within 10 minutes of deciding', coalesce(nullif(act.decided_by_name, ''), 'whoever decided it')
        using errcode = '42501';
    end if;
  elsif act.status <> 'pending' then
    raise exception 'this draft was already % by %', act.status, coalesce(nullif(act.decided_by_name, ''), 'someone else')
      using errcode = 'P0001';
  end if;

  update public.ai_actions set
    status = decision,
    detail = coalesce(nullif(btrim(final_detail), ''), detail),
    decided_by = case when decision = 'pending' then null else uid end,
    decided_by_name = case when decision = 'pending' then '' else member.full_name end,
    decided_at = case when decision = 'pending' then null else now() end
  where id = act.id
  returning * into act;

  insert into public.ai_action_log (action_id, workspace_id, status, detail, actor_id, actor_name, actor_role)
  values (act.id, act.workspace_id, decision, act.detail, uid, member.full_name, member.role);

  return act;
end;
$$;

-- Offboarding: an admin removes someone's membership. Every table checks
-- membership on each request, so their access ends immediately. Admins can't
-- remove themselves, so a hospital is never left without one.
create function public.remove_member(ws uuid, member_id uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  removed integer;
begin
  if not private.is_admin(ws) then
    raise exception 'only an administrator can remove access' using errcode = '42501';
  end if;
  if member_id = uid then
    raise exception 'you cannot remove your own access' using errcode = '42501';
  end if;
  delete from public.workspace_members where workspace_id = ws and user_id = member_id;
  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke all on function public.remove_member(uuid, uuid) from public, anon;
grant execute on function public.remove_member(uuid, uuid) to authenticated;

-- Sign-up: the plan and team size are no longer taken from the form. Anyone can
-- put anything in sign-up metadata, so a client could otherwise start on Enterprise.
create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := new.raw_user_meta_data;
  ws_id uuid;
  ws_slug text;
begin
  -- Invited staff sign up without a workspace; they join through their invite.
  if coalesce(btrim(meta ->> 'workspace_name'), '') = '' then
    return new;
  end if;

  ws_slug := coalesce(nullif(meta ->> 'workspace_slug', ''), 'workspace');
  -- ponytail: check-then-insert can race; the unique constraint still wins, the
  -- loser's sign-up fails and can simply be retried.
  if exists (select 1 from public.workspaces where slug = ws_slug) then
    ws_slug := ws_slug || '-' || substr(md5(gen_random_uuid()::text), 1, 5);
  end if;

  -- plan_id and team_size take their column defaults.
  insert into public.workspaces (name, slug, facility_type)
  values (btrim(meta ->> 'workspace_name'), ws_slug, coalesce(meta ->> 'facility_type', 'hospital'))
  returning id into ws_id;

  insert into public.workspace_members (workspace_id, user_id, role, full_name)
  values (ws_id, new.id, 'admin', coalesce(btrim(meta ->> 'full_name'), ''));

  insert into public.invites (workspace_id, email, role, invited_by)
  select ws_id, lower(btrim(i ->> 'email')), (i ->> 'role')::public.app_role, new.id
  from jsonb_array_elements(coalesce(meta -> 'invites', '[]'::jsonb)) as i
  where coalesce(btrim(i ->> 'email'), '') <> ''
  on conflict (workspace_id, email) do nothing;

  return new;
end;
$$;
