-- Teacher removes one student from a class they own. Only the membership row is deleted: homework
-- recipients, submissions, answers and feedback stay for teacher review, and the student homework
-- functions deny access because they re-check current membership. Re-joining stays possible by class
-- code or a new invitation.
create function public.remove_class_member(p_class_id uuid, p_student_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  authenticated_teacher_id uuid := (select auth.uid());
begin
  if authenticated_teacher_id is null or not (select public.is_teacher()) then
    raise exception using
      errcode = '42501',
      message = 'Teacher authentication is required';
  end if;

  perform 1
  from public.classes as class_record
  where class_record.id = p_class_id
    and class_record.teacher_id = authenticated_teacher_id
  for key share;

  if not found then
    raise exception using
      errcode = '42501',
      message = 'Class ownership is required';
  end if;

  if p_student_id is null then
    raise exception using
      errcode = 'P0002',
      message = 'Class member is unavailable';
  end if;

  -- Same key as accept_class_by_code / accept_class_invitation, so removal and re-join of one pair serialise.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_class_id::text || ':' || p_student_id::text, 0)
  );

  delete from public.class_memberships as membership
  where membership.class_id = p_class_id
    and membership.student_id = p_student_id;

  if not found then
    raise exception using
      errcode = 'P0002',
      message = 'Class member is unavailable';
  end if;
end;
$$;

revoke all on function public.remove_class_member(uuid, uuid) from public, anon;
grant execute on function public.remove_class_member(uuid, uuid) to authenticated;
