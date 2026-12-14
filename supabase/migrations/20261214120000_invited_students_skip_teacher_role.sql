-- Accounts created from a class invitation must not receive the default teacher role.
-- The invited-signup endpoint marks them with app_metadata.invited_role = 'student';
-- app_metadata can only be written with the service role, so users cannot forge it.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id)
  values (new.id);

  insert into public.profile_roles (user_id, role)
  values (
    new.id,
    case
      when new.raw_app_meta_data ->> 'invited_role' = 'student' then 'student'
      else 'teacher'
    end
  );

  return new;
end;
$$;
