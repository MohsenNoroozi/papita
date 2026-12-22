-- پیشرفت بر اساس منبع + امتیاز آزمون‌های واژه و عبارت
-- واژه بیرون از جعبه: deleted = true و box = null (امتیازها می‌مانند)

-- source_id عمداً کلید خارجی ندارد تا حذف منبع، sync کاربر را متوقف نکند
alter table public.user_progress
    add column source_id bigint,
    add column q1 smallint check (q1 between 0 and 100),
    add column q2 smallint check (q2 between 0 and 100),
    add column q3 smallint check (q3 between 0 and 100),
    add column q4 smallint check (q4 between 0 and 100);

create table public.user_phrase_progress
(
    user_id           uuid        not null references auth.users (id) on delete cascade on update cascade,
    phrase_id         bigint      not null references public.phrases (id) on delete cascade on update cascade,
    source_id         bigint,
    views             integer     not null default 0 check (views >= 0),
    q1                smallint check (q1 between 0 and 100),
    q2                smallint check (q2 between 0 and 100),
    client_updated_ms bigint      not null,
    created_at        timestamptz not null default now(),
    updated_at        timestamptz not null default now(),
    primary key (user_id, phrase_id)
);
create index user_phrase_progress_sync_idx on public.user_phrase_progress (user_id, updated_at);

create trigger t_upp
    before update
    on public.user_phrase_progress
    for each row
execute function set_updated_at();

alter table public.user_phrase_progress
    enable row level security;
revoke all on public.user_phrase_progress from anon;
create policy own on public.user_phrase_progress for all to authenticated
    using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy admin_all on public.user_phrase_progress for all to authenticated
    using (public.is_admin()) with check (public.is_admin());

-- امضای جدید؛ phrase_changes پیش‌فرض دارد تا نسخه‌های قدیمی اپ هم کار کنند
drop function public.sync_progress(jsonb, timestamptz);

create function public.sync_progress(changes jsonb, since timestamptz, phrase_changes jsonb default '[]'::jsonb)
    returns jsonb
    language plpgsql
    security invoker
    set search_path = public as
$$
begin
    -- اگر کلید q در ورودی نباشد (اپ قدیمی) مقدار قبلی حفظ می‌شود؛ null صریح یعنی پاک شود
    -- join با words: واژه‌ای که دیگر وجود ندارد نادیده گرفته می‌شود
    insert into user_progress (user_id, word_id, source_id, box, due, client_updated_ms, deleted, q1, q2, q3, q4)
    select auth.uid(),
           w.id,
           coalesce((c ->> 'sourceId')::bigint, p.source_id),
           case when coalesce((c ->> 'deleted')::boolean, false) then null else (c ->> 'box')::smallint end,
           case when coalesce((c ->> 'deleted')::boolean, false) then null
                else to_timestamp((c ->> 'due')::bigint / 1000.0) end,
           coalesce(c ->> 'clientUpdatedMs', c ->> 'u')::bigint,
           coalesce((c ->> 'deleted')::boolean, false),
           case when c ? 'q1' then (c ->> 'q1')::smallint else p.q1 end,
           case when c ? 'q2' then (c ->> 'q2')::smallint else p.q2 end,
           case when c ? 'q3' then (c ->> 'q3')::smallint else p.q3 end,
           case when c ? 'q4' then (c ->> 'q4')::smallint else p.q4 end
    from jsonb_array_elements(changes) c
             join words w on w.id = (c ->> 'wordId')::bigint
             left join user_progress p on p.user_id = auth.uid() and p.word_id = w.id
    on conflict (user_id, word_id) do update
        set source_id         = excluded.source_id,
            box               = excluded.box,
            due               = excluded.due,
            client_updated_ms = excluded.client_updated_ms,
            deleted           = excluded.deleted,
            q1                = excluded.q1,
            q2                = excluded.q2,
            q3                = excluded.q3,
            q4                = excluded.q4
    -- >= تا ارسال دوباره بعد از مهاجرت (با همان u) source_id را پر کند
    where excluded.client_updated_ms >= user_progress.client_updated_ms;

    insert into user_phrase_progress (user_id, phrase_id, source_id, views, q1, q2, client_updated_ms)
    select auth.uid(),
           ph.id,
           (c ->> 'sourceId')::bigint,
           coalesce((c ->> 'views')::integer, 0),
           (c ->> 'q1')::smallint,
           (c ->> 'q2')::smallint,
           (c ->> 'clientUpdatedMs')::bigint
    from jsonb_array_elements(phrase_changes) c
             join phrases ph on ph.id = (c ->> 'phraseId')::bigint
    on conflict (user_id, phrase_id) do update
        set source_id         = coalesce(excluded.source_id, user_phrase_progress.source_id),
            views             = excluded.views,
            q1                = excluded.q1,
            q2                = excluded.q2,
            client_updated_ms = excluded.client_updated_ms
    where excluded.client_updated_ms >= user_phrase_progress.client_updated_ms;

    return jsonb_build_object(
            'changes', coalesce((select jsonb_agg(jsonb_build_object(
                    'wordId', word_id, 'sourceId', source_id, 'box', box,
                    'due', (extract(epoch from due) * 1000)::bigint,
                    'clientUpdatedMs', client_updated_ms, 'u', client_updated_ms,
                    'deleted', deleted,
                    'q1', q1, 'q2', q2, 'q3', q3, 'q4', q4))
                                 from user_progress
                                 where user_id = auth.uid()
                                   and updated_at > since), '[]'::jsonb),
            'phraseChanges', coalesce((select jsonb_agg(jsonb_build_object(
                    'phraseId', phrase_id, 'sourceId', source_id, 'views', views,
                    'q1', q1, 'q2', q2, 'u', client_updated_ms))
                                       from user_phrase_progress
                                       where user_id = auth.uid()
                                         and updated_at > since), '[]'::jsonb),
            'nextSince', now() - interval '5 seconds'
           );
end
$$;

revoke all on function public.sync_progress(jsonb, timestamptz, jsonb) from public, anon;
grant execute on function public.sync_progress(jsonb, timestamptz, jsonb) to authenticated;

-- ادغام واژه‌ها باید ستون‌های جدید را هم منتقل کند
create or replace function public.merge_words(p_target_id bigint, p_source_id bigint)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
    if not public.is_admin() then
        raise exception 'forbidden' using errcode = '42501';
    end if;
    if p_target_id is null or p_source_id is null or p_target_id <= 0
       or p_source_id <= 0 or p_target_id = p_source_id then
        raise exception 'invalid word ids' using errcode = '22023';
    end if;

    perform id from words
    where id in (p_target_id, p_source_id) and not deleted
    order by id for update;
    if (select count(*) from words where id in (p_target_id, p_source_id) and not deleted) <> 2 then
        raise exception 'word not found' using errcode = 'P0002';
    end if;

    update source_words target
    set position = donor.position, example = donor.example,
        example_fa = donor.example_fa, deleted = false
    from source_words donor
    where target.word_id = p_target_id and donor.word_id = p_source_id
      and target.source_id = donor.source_id and target.deleted and not donor.deleted;
    delete from source_words donor
    using source_words target
    where donor.word_id = p_source_id and target.word_id = p_target_id
      and donor.source_id = target.source_id;
    update source_words set word_id = p_target_id where word_id = p_source_id;

    insert into media_words (media_id, word_id, created_at, updated_at)
    select media_id, p_target_id, created_at, now_ms() from media_words where word_id = p_source_id
    on conflict (media_id, word_id) do nothing;
    delete from media_words where word_id = p_source_id;

    insert into user_progress (user_id, word_id, source_id, box, due, client_updated_ms, deleted,
                               q1, q2, q3, q4, created_at, updated_at)
    select user_id, p_target_id, source_id, box, due, client_updated_ms, deleted,
           q1, q2, q3, q4, created_at, now()
    from user_progress where word_id = p_source_id
    on conflict (user_id, word_id) do nothing;
    delete from user_progress where word_id = p_source_id;
    delete from words where id = p_source_id;
end;
$$;
