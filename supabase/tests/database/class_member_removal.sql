begin;

select plan(32);

insert into auth.users (
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at
)
values
  ('74000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'removal-owner@example.test', 'not-used-by-tests', now(), '{}', '{}', now(), now()),
  ('74000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'removal-other-teacher@example.test', 'not-used-by-tests', now(), '{}', '{}', now(), now()),
  ('74000000-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'removal-student@example.test', 'not-used-by-tests', now(), '{}', '{}', now(), now()),
  ('74000000-0000-0000-0000-000000000004', 'authenticated', 'authenticated', 'removal-classmate@example.test', 'not-used-by-tests', now(), '{}', '{}', now(), now());

delete from public.profile_roles
where user_id in (
  '74000000-0000-0000-0000-000000000001',
  '74000000-0000-0000-0000-000000000002',
  '74000000-0000-0000-0000-000000000003',
  '74000000-0000-0000-0000-000000000004'
);

insert into public.profile_roles (user_id, role)
values
  ('74000000-0000-0000-0000-000000000001', 'teacher'),
  ('74000000-0000-0000-0000-000000000002', 'teacher'),
  ('74000000-0000-0000-0000-000000000003', 'student'),
  ('74000000-0000-0000-0000-000000000004', 'student');

insert into public.classes (id, teacher_id, name, class_code)
values ('75000000-0000-0000-0000-000000000001', '74000000-0000-0000-0000-000000000001', 'Matematyka 4R', 'RM01ABCD');

insert into public.class_memberships (class_id, student_id)
values
  ('75000000-0000-0000-0000-000000000001', '74000000-0000-0000-0000-000000000003'),
  ('75000000-0000-0000-0000-000000000001', '74000000-0000-0000-0000-000000000004');

-- One certified exercise (0 + 1 = 1) approved through the real authority path.
create temporary table removal_exercise_fixture (exercise_id uuid not null);
do $$
begin
  insert into public.exercise_verifications (
    id, teacher_id, candidate_id, candidate_text, proposed_canonical_answer,
    grade, topic, difficulty, outcome, verified_answer, verifier_identity,
    verifier_version, verified_at, rationale, arithmetic_structure, authority_version
  )
  values (
    '76000000-0000-0000-0000-000000000001', '74000000-0000-0000-0000-000000000001',
    'removal-fixture', 'Oblicz wartość wyrażenia: (0 + 1). Podaj wynik jako jedną liczbę naturalną.',
    '1', '4', 'addition-subtraction', 'easy', 'unique_answer', '1', 'test-verifier',
    'authority-v1', '2026-10-01 08:00:00+00', 'Hand-calculated literal fixture.',
    '{"version":1,"expression":{"kind":"add","left":{"kind":"number","value":0},"right":{"kind":"number","value":1}}}'::jsonb,
    1
  );

  perform pg_catalog.set_config('request.jwt.claim.sub', '74000000-0000-0000-0000-000000000001', true);
  insert into removal_exercise_fixture (exercise_id)
  select approval.exercise_id
  from public.approve_verified_exercises(array['76000000-0000-0000-0000-000000000001'::uuid]) as approval;
end;
$$;

insert into public.homework_assignments (
  id, class_id, teacher_id, title, grade, topic, difficulty, exercise_count,
  idempotency_key, request_fingerprint, created_at
)
values
  ('77000000-0000-0000-0000-000000000001', '75000000-0000-0000-0000-000000000001', '74000000-0000-0000-0000-000000000001', 'Submitted before removal', '4', 'addition-subtraction', 'easy', 1, '77100000-0000-0000-0000-000000000001', md5('77000000-0000-0000-0000-000000000001'), '2026-10-20 10:00:00+00'),
  ('77000000-0000-0000-0000-000000000002', '75000000-0000-0000-0000-000000000001', '74000000-0000-0000-0000-000000000001', 'Pending at removal', '4', 'addition-subtraction', 'easy', 1, '77100000-0000-0000-0000-000000000002', md5('77000000-0000-0000-0000-000000000002'), '2026-10-21 10:00:00+00');

insert into public.homework_recipients (id, assignment_id, student_id, set_signature)
values
  ('78000000-0000-0000-0000-000000000001', '77000000-0000-0000-0000-000000000001', '74000000-0000-0000-0000-000000000003', 'removal-submitted'),
  ('78000000-0000-0000-0000-000000000002', '77000000-0000-0000-0000-000000000002', '74000000-0000-0000-0000-000000000003', 'removal-pending');

insert into public.homework_recipient_exercises (recipient_id, exercise_id, position)
select recipient_id, fixture.exercise_id, 1::smallint
from (values
  ('78000000-0000-0000-0000-000000000001'::uuid),
  ('78000000-0000-0000-0000-000000000002'::uuid)
) as recipients(recipient_id)
cross join removal_exercise_fixture as fixture;

select has_function(
  'public',
  'remove_class_member',
  array['uuid', 'uuid'],
  'The class member removal function exists'
);
select ok(
  (select prosecdef from pg_catalog.pg_proc where oid = 'public.remove_class_member(uuid, uuid)'::regprocedure),
  'Class member removal runs as SECURITY DEFINER'
);
select ok(
  not has_function_privilege('anon', 'public.remove_class_member(uuid, uuid)', 'execute'),
  'Anonymous sessions cannot execute class member removal'
);
select ok(
  (select proacl is not null from pg_catalog.pg_proc where oid = 'public.remove_class_member(uuid, uuid)'::regprocedure)
  and not exists (
    select 1
    from pg_catalog.pg_proc as proc
    cross join lateral pg_catalog.aclexplode(proc.proacl) as acl
    where proc.oid = 'public.remove_class_member(uuid, uuid)'::regprocedure
      and acl.grantee = 0
      and acl.privilege_type = 'EXECUTE'
  ),
  'PUBLIC has no execute grant on class member removal'
);
select ok(
  has_function_privilege('authenticated', 'public.remove_class_member(uuid, uuid)', 'execute'),
  'Authenticated sessions can execute class member removal'
);
select ok(
  not has_table_privilege('authenticated', 'public.class_memberships', 'delete'),
  'Authenticated sessions still have no direct delete on memberships'
);
select ok(
  (select relrowsecurity from pg_catalog.pg_class where oid = 'public.class_memberships'::regclass),
  'Row level security stays enabled on memberships'
);

-- The student submits one assignment and the teacher leaves feedback while the student is a member.
set local role authenticated;
select set_config('request.jwt.claim.sub', '74000000-0000-0000-0000-000000000003', true);
select ok(
  (public.submit_student_homework(
    '77000000-0000-0000-0000-000000000001',
    '[{"position":1,"answer":"1"}]'::jsonb
  ) ->> 'passed') = 'true',
  'A current member submits homework before removal'
);
select set_config('request.jwt.claim.sub', '74000000-0000-0000-0000-000000000001', true);
select ok(
  (public.save_homework_submission_feedback(
    '77000000-0000-0000-0000-000000000001',
    '74000000-0000-0000-0000-000000000003',
    'Dobra robota'
  ) -> 'feedback' ->> 'body') = 'Dobra robota',
  'The owner leaves feedback before removal'
);

select set_config('request.jwt.claim.sub', '74000000-0000-0000-0000-000000000003', true);
select throws_ok(
  $$select public.remove_class_member('75000000-0000-0000-0000-000000000001', '74000000-0000-0000-0000-000000000004')$$,
  '42501',
  'Teacher authentication is required',
  'A student cannot remove a class member'
);
select set_config('request.jwt.claim.sub', '74000000-0000-0000-0000-000000000002', true);
select throws_ok(
  $$select public.remove_class_member('75000000-0000-0000-0000-000000000001', '74000000-0000-0000-0000-000000000003')$$,
  '42501',
  'Class ownership is required',
  'A teacher who does not own the class cannot remove its member'
);

reset role;
select is(
  (select count(*) from public.class_memberships where class_id = '75000000-0000-0000-0000-000000000001'),
  2::bigint,
  'Denied removals leave every membership row in place'
);

set local role anon;
select throws_ok(
  $$select public.remove_class_member('75000000-0000-0000-0000-000000000001', '74000000-0000-0000-0000-000000000003')$$,
  '42501',
  null,
  'Anonymous sessions are denied before the function body runs'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '74000000-0000-0000-0000-000000000001', true);
select lives_ok(
  $$select public.remove_class_member('75000000-0000-0000-0000-000000000001', '74000000-0000-0000-0000-000000000003')$$,
  'The owning teacher removes a class member'
);

reset role;
select is(
  (select count(*) from public.class_memberships
   where class_id = '75000000-0000-0000-0000-000000000001'
     and student_id = '74000000-0000-0000-0000-000000000003'),
  0::bigint,
  'The removed membership row is gone'
);
select is(
  (select count(*) from public.class_memberships
   where class_id = '75000000-0000-0000-0000-000000000001'
     and student_id = '74000000-0000-0000-0000-000000000004'),
  1::bigint,
  'Other members of the class are untouched'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '74000000-0000-0000-0000-000000000001', true);
select throws_ok(
  $$select public.remove_class_member('75000000-0000-0000-0000-000000000001', '74000000-0000-0000-0000-000000000003')$$,
  'P0002',
  'Class member is unavailable',
  'Removing a student who is no longer a member is a non-disclosing not-found'
);
select throws_ok(
  $$select public.remove_class_member('75000000-0000-0000-0000-000000000001', '74000000-0000-0000-0000-0000000000ff')$$,
  'P0002',
  'Class member is unavailable',
  'An unknown student id gets the same not-found as a former member'
);
select throws_ok(
  $$select public.remove_class_member('75000000-0000-0000-0000-0000000000ff', '74000000-0000-0000-0000-000000000004')$$,
  '42501',
  'Class ownership is required',
  'An unknown class id is denied like a class owned by someone else'
);

reset role;
select is(
  (select count(*) from public.homework_recipients where student_id = '74000000-0000-0000-0000-000000000003'),
  2::bigint,
  'Homework recipient rows remain after removal'
);
select is(
  (select count(*) from public.homework_recipient_exercises
   where recipient_id in ('78000000-0000-0000-0000-000000000001', '78000000-0000-0000-0000-000000000002')),
  2::bigint,
  'Assigned exercise rows remain after removal'
);
select is(
  (select count(*) from public.homework_submissions where recipient_id = '78000000-0000-0000-0000-000000000001'),
  1::bigint,
  'The submission remains after removal'
);
select is(
  (select count(*) from public.homework_submission_answers where recipient_id = '78000000-0000-0000-0000-000000000001'),
  1::bigint,
  'Submitted answers remain after removal'
);
select is(
  (select count(*)
   from public.homework_submission_feedback as feedback
   join public.homework_submissions as submission on submission.id = feedback.submission_id
   where submission.recipient_id = '78000000-0000-0000-0000-000000000001'),
  1::bigint,
  'Teacher feedback remains after removal'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '74000000-0000-0000-0000-000000000001', true);
select is(
  (
    select (review -> 'student' ->> 'is_member') || '|' || (review -> 'submission' ->> 'passed')
    from (select public.get_teacher_homework_submission(
      '77000000-0000-0000-0000-000000000001',
      '74000000-0000-0000-0000-000000000003'
    ) as review) as teacher_view
  ),
  'false|true',
  'The teacher still reviews the submitted result, marked as no longer a member'
);

select set_config('request.jwt.claim.sub', '74000000-0000-0000-0000-000000000003', true);
select is(
  (select count(*) from public.list_my_class_memberships()
   where class_id = '75000000-0000-0000-0000-000000000001'),
  0::bigint,
  'The removed student no longer sees the class among joined classes'
);
select is(
  (select count(*) from public.list_student_homework()),
  0::bigint,
  'The removed student no longer sees the class homework in the list'
);
select throws_ok(
  $$select public.get_student_homework('77000000-0000-0000-0000-000000000002')$$,
  'P0002',
  'Homework is unavailable',
  'The removed student cannot open pending homework'
);
select throws_ok(
  $$select public.get_student_homework('77000000-0000-0000-0000-000000000001')$$,
  'P0002',
  'Homework is unavailable',
  'The removed student cannot reopen a submitted result'
);
select throws_ok(
  $$select public.submit_student_homework(
      '77000000-0000-0000-0000-000000000002',
      '[{"position":1,"answer":"1"}]'::jsonb
    )$$,
  'P0002',
  'Homework is unavailable',
  'The removed student cannot submit pending homework'
);

-- Known limitation (decision 5): re-joining by class code is allowed after removal.
select is(
  (select already_member from public.accept_class_by_code('RM01ABCD')),
  false,
  'A removed student can re-join by class code as a new membership'
);
reset role;
select is(
  (select count(*) from public.class_memberships
   where class_id = '75000000-0000-0000-0000-000000000001'
     and student_id = '74000000-0000-0000-0000-000000000003'),
  1::bigint,
  'Re-joining recreates exactly one membership row'
);

select * from finish();
rollback;
