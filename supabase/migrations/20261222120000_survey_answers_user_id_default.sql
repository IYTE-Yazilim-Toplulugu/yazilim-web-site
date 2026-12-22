-- survey_answers.user_id canlıda gen_random_uuid() varsayılanıyla geliyordu:
-- girişsiz cevapta user_id boş kalmıyor, rastgele bir uuid alıyor ve
-- survey_answers_insert politikasının "auth.uid() is null and user_id is null"
-- şartını düşürüyordu (42501). user_id yalnız gerçek bir üye id'si ya da null olmalı.
begin;

alter table public.survey_answers alter column user_id drop default;

commit;
