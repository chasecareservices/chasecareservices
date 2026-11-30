-- =============================================================================
-- Blended learning (owner request, 30 Nov 2026):
--   * Knowledge checks: practice questions at the end of a lesson, with instant
--     feedback and the explanation (course_quiz_questions.lesson_id). They don't
--     count towards the final assessment.
--   * Care scenarios: a situation shown above a question (course_quiz_questions.scenario).
--   * Answer review after the final assessment (quiz_review): which answers were
--     right; after a pass, the correct answers and explanations too.
--   * Practical assessment: courses can require a practical sign-off by a trainer
--     before the certificate is issued (courses.practical_required, record_practical).
--   * Accessibility: lesson transcripts and captions files.
--   * Learning pathway: courses.pathway_step and courses.next_course_id.
-- Safe to run more than once.
-- =============================================================================

-- ---------- New columns ----------
alter table public.course_lessons
  add column if not exists transcript   text check (char_length(transcript) <= 60000),
  add column if not exists captions_url text check (captions_url ~* '^https://' and char_length(captions_url) <= 500);
comment on column public.course_lessons.transcript is 'Text of the lesson video, for people who cannot listen to it.';
comment on column public.course_lessons.captions_url is 'Captions file (WebVTT, .vtt) for a video file. YouTube and Vimeo videos use their own captions.';

alter table public.course_quiz_questions
  add column if not exists scenario  text check (char_length(scenario) <= 2000),
  add column if not exists lesson_id uuid references public.course_lessons (id) on delete cascade;
comment on column public.course_quiz_questions.scenario is 'A care scenario shown above the question.';
comment on column public.course_quiz_questions.lesson_id is 'Set: a practice knowledge check after that lesson. Empty: part of the final assessment.';
create index if not exists course_quiz_questions_lesson_idx on public.course_quiz_questions (lesson_id) where lesson_id is not null;

alter table public.courses
  add column if not exists practical_required    boolean not null default false,
  add column if not exists practical_description text check (char_length(practical_description) <= 1000),
  add column if not exists pathway_step          integer check (pathway_step between 1 and 50),
  add column if not exists next_course_id        uuid references public.courses (id) on delete set null;
do $c$ begin
  alter table public.courses add constraint courses_next_course_not_self check (next_course_id is null or next_course_id <> id);
exception when duplicate_object then null; end $c$;
comment on column public.courses.practical_required is 'A trainer must sign off a practical assessment before the certificate is issued.';
comment on column public.courses.pathway_step is 'Position in the ChaseCare learning pathway (1 = first). Empty: not part of the pathway.';
comment on column public.courses.next_course_id is 'The course recommended after this one.';

alter table public.course_enrolments
  add column if not exists theory_passed_at    timestamptz,
  add column if not exists practical_passed_at timestamptz,
  add column if not exists practical_by        uuid references auth.users (id) on delete set null,
  add column if not exists practical_note      text check (char_length(practical_note) <= 1000);
comment on column public.course_enrolments.theory_passed_at is 'Lessons and final assessment done. The course is complete once any practical is signed off too.';

-- Learners who already finished passed the theory then.
update public.course_enrolments set theory_passed_at = completed_at where status = 'completed' and theory_passed_at is null;

-- ---------- Completing a course ----------
-- Finishes the course (and issues the certificate) once the theory is passed and,
-- where needed, the practical has been signed off. Returns the certificate number.
create or replace function private.finish_if_ready(enrolment uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.course_enrolments;
  c public.courses;
begin
  select * into e from public.course_enrolments where id = enrolment;
  if not found then return null; end if;
  if e.status = 'completed' then
    return (select number from public.certificates where enrolment_id = e.id);
  end if;
  if e.status <> 'enrolled' or e.theory_passed_at is null then return null; end if;
  select * into c from public.courses where id = e.course_id;
  if c.practical_required and e.practical_passed_at is null then return null; end if;
  update public.course_enrolments set status = 'completed', completed_at = coalesce(completed_at, now()) where id = e.id;
  return private.issue_certificate(e.id);
end;
$$;

-- All lessons done and no final assessment: the theory is passed.
create or replace function private.maybe_complete(enrolment uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.course_enrolments;
  remaining int;
  has_quiz boolean;
begin
  select * into e from public.course_enrolments where id = enrolment;
  if e.status = 'completed' then
    return (select number from public.certificates where enrolment_id = e.id);
  end if;
  select count(*) into remaining from public.course_lessons l
  where l.course_id = e.course_id and l.published
    and not exists (select 1 from public.lesson_progress p where p.lesson_id = l.id and p.user_id = e.user_id);
  select exists (select 1 from public.course_quiz_questions q where q.course_id = e.course_id and q.lesson_id is null) into has_quiz;
  if remaining = 0 and not has_quiz then
    update public.course_enrolments set theory_passed_at = coalesce(theory_passed_at, now()) where id = e.id;
    return private.finish_if_ready(e.id);
  end if;
  return null;
end;
$$;

-- The final assessment questions (not the lesson knowledge checks), without the answers.
drop function if exists public.course_quiz(uuid);
create function public.course_quiz(course uuid)
returns table (id uuid, question text, options text[], sort_order int, scenario text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (private.my_enrolment(course)).id is null and not public.has_permission('academy.view') then
    raise exception 'You are not enrolled on this course' using errcode = '42501';
  end if;
  return query select q.id, q.question, q.options, q.sort_order, q.scenario from public.course_quiz_questions q
               where q.course_id = course and q.lesson_id is null order by q.sort_order, q.created_at;
end;
$$;

-- Marks the final assessment. answers[i] is the chosen option for the i-th question (in course_quiz order).
drop function if exists public.submit_quiz(uuid, integer[]);
create function public.submit_quiz(course uuid, answers integer[])
returns table (score int, total int, passed boolean, pass_mark int, certificate_number text, practical_pending boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  e        public.course_enrolments;
  c        public.courses;
  correct  int[];
  s        int := 0;
  t        int;
  ok       boolean;
  cert     text;
begin
  e := private.my_enrolment(course);
  if e.id is null then raise exception 'You are not enrolled on this course' using errcode = '42501'; end if;
  if exists (
    select 1 from public.course_lessons l
    where l.course_id = course and l.published
      and not exists (select 1 from public.lesson_progress p where p.lesson_id = l.id and p.user_id = e.user_id)
  ) then
    raise exception 'Finish every lesson before the assessment' using errcode = '55000';
  end if;
  if (select count(*) from public.quiz_attempts a where a.enrolment_id = e.id and a.created_at > now() - interval '1 day') >= 5 then
    raise exception 'You have tried 5 times today. Please review the lessons and try again tomorrow.' using errcode = '54000';
  end if;
  select * into c from public.courses where id = course;
  select array_agg(q.correct_option order by q.sort_order, q.created_at) into correct
  from public.course_quiz_questions q where q.course_id = course and q.lesson_id is null;
  t := coalesce(array_length(correct, 1), 0);
  if t = 0 then raise exception 'This course has no assessment' using errcode = 'P0002'; end if;
  if coalesce(array_length(answers, 1), 0) <> t then
    raise exception 'Please answer every question' using errcode = '22023';
  end if;
  for i in 1..t loop
    if answers[i] = correct[i] then s := s + 1; end if;
  end loop;
  ok := s * 100 >= c.pass_mark * t;
  insert into public.quiz_attempts (enrolment_id, user_id, score, total, passed, answers) values (e.id, e.user_id, s, t, ok, answers);
  if ok then
    update public.course_enrolments set theory_passed_at = coalesce(theory_passed_at, now()) where id = e.id;
    cert := private.finish_if_ready(e.id);
  end if;
  return query select s, t, ok, c.pass_mark, cert, (ok and cert is null and c.practical_required);
end;
$$;

-- The learner's latest final assessment, question by question. The correct answers
-- and explanations are only shown once they have passed (so they can't be copied).
create or replace function public.quiz_review(course uuid)
returns table (n int, question text, scenario text, options text[], chosen int, is_correct boolean, correct_option int, explanation text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  e public.course_enrolments;
  a public.quiz_attempts;
begin
  e := private.my_enrolment(course);
  if e.id is null then raise exception 'You are not enrolled on this course' using errcode = '42501'; end if;
  select * into a from public.quiz_attempts x where x.enrolment_id = e.id order by x.created_at desc, x.passed desc limit 1;
  if not found then return; end if;
  return query
    select q.n::int, q.question, q.scenario, q.options, a.answers[q.n::int], a.answers[q.n::int] = q.correct_option,
           case when a.passed then q.correct_option end,
           case when a.passed then q.explanation end
    from (select x.*, row_number() over (order by x.sort_order, x.created_at) as n
          from public.course_quiz_questions x where x.course_id = course and x.lesson_id is null) q
    where q.n <= coalesce(array_length(a.answers, 1), 0)
    order by q.n;
end;
$$;

-- Practice questions at the end of a lesson, with the answers and explanations
-- (they're for learning, not marked).
create or replace function public.lesson_checks(lesson uuid)
returns table (id uuid, scenario text, question text, options text[], correct_option int, explanation text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  l public.course_lessons;
begin
  select * into l from public.course_lessons x where x.id = lesson;
  if not found then return; end if;
  if (private.my_enrolment(l.course_id)).id is null and not public.has_permission('academy.view') then
    raise exception 'You are not enrolled on this course' using errcode = '42501';
  end if;
  return query select q.id, q.scenario, q.question, q.options, q.correct_option, q.explanation
               from public.course_quiz_questions q where q.lesson_id = lesson order by q.sort_order, q.created_at;
end;
$$;

-- A trainer signs off (or records "not yet" for) a learner's practical assessment.
-- Returns the certificate number if that completed the course.
create or replace function public.record_practical(enrolment uuid, passed boolean, note text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.course_enrolments;
begin
  if not public.has_permission('academy.edit') then
    raise exception 'You need permission to edit Academy records' using errcode = '42501';
  end if;
  select * into e from public.course_enrolments x where x.id = enrolment for update;
  if not found or e.status = 'withdrawn' then raise exception 'Learner not found' using errcode = 'P0002'; end if;
  if e.status = 'completed' and not passed then
    raise exception 'This learner has already completed the course' using errcode = '55000';
  end if;
  update public.course_enrolments
  set practical_passed_at = case when passed then coalesce(practical_passed_at, now()) end,
      practical_by = (select auth.uid()),
      practical_note = nullif(left(trim(coalesce(note, '')), 1000), '')
  where id = e.id;
  return private.finish_if_ready(e.id);
end;
$$;

-- ---------- Access ----------
revoke all on function private.finish_if_ready(uuid) from public;
revoke all on function public.course_quiz(uuid), public.submit_quiz(uuid, integer[]), public.quiz_review(uuid),
  public.lesson_checks(uuid), public.record_practical(uuid, boolean, text) from public;
grant execute on function public.course_quiz(uuid), public.submit_quiz(uuid, integer[]), public.quiz_review(uuid),
  public.lesson_checks(uuid), public.record_practical(uuid, boolean, text) to authenticated;
