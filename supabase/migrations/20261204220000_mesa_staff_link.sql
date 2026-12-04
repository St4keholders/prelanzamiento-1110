-- ===========================================================================
-- Mesa del equipo 1110 (staff): su enlace /m/CÓDIGO ahora sí sirve para entrar.
-- Las mesas de jugadores siguen usando team_take_seat; la mesa staff no se
-- puede tomar desde la lista, solo con su código (que comparten los admins).
--   * No depende del horario de reservas: el staff puede entrar cuando sea.
--   * Si la persona estaba en otra mesa, se cambia (misma regla de capitanía
--     que team_take_seat) y se borran sus invitaciones pendientes.
-- Correr DESPUÉS de 20261120030000_mesas_abiertas.sql.
-- ===========================================================================

create or replace function public.team_join_staff(
  p_participant uuid,
  p_code text,
  p_squirrel text default null,
  p_now timestamptz default null
)
returns public.teams
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := coalesce(p_now, now());
  v_ev public.event_settings;
  v_team public.teams;
  v_old public.team_members;
  v_old_team public.teams;
  v_next uuid;
  v_squirrel text;
  v_email text;
begin
  -- Serializa con las demás tomas de puesto.
  select * into v_ev from public.event_settings where id = 1 for update;

  select * into v_team from public.teams
   where join_code = upper(btrim(p_code)) and staff
   for update;
  if not found then
    raise exception 'table_invalid' using errcode = 'P0001';
  end if;

  select * into v_old from public.team_members where participant_id = p_participant;
  if found and v_old.team_id = v_team.id then
    raise exception 'already_here' using errcode = 'P0001';
  end if;

  if public.team_seats_used(v_team.id) >= v_ev.seats_per_table then
    raise exception 'team_full' using errcode = 'P0001';
  end if;

  v_squirrel := coalesce(p_squirrel, v_old.squirrel);
  if v_squirrel is null then
    raise exception 'invalid' using errcode = 'P0001';
  end if;

  -- Deja la mesa anterior.
  if v_old.id is not null then
    select * into v_old_team from public.teams where id = v_old.team_id for update;
    delete from public.team_members where id = v_old.id;
    if v_old_team.captain_id = p_participant then
      select participant_id into v_next
        from public.team_members where team_id = v_old_team.id
       order by joined_at, id limit 1;
      if v_next is null then
        delete from public.teams where id = v_old_team.id;
      else
        update public.teams set captain_id = v_next where id = v_old_team.id;
      end if;
    end if;
  end if;

  select email into v_email from public.participants where id = p_participant;
  delete from public.team_invites where email = v_email;

  insert into public.team_members (team_id, participant_id, squirrel, joined_at)
  values (v_team.id, p_participant, v_squirrel, v_now);

  return v_team;
end;
$$;

revoke execute on function public.team_join_staff(uuid, text, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.team_join_staff(uuid, text, text, timestamptz)
  to service_role;
