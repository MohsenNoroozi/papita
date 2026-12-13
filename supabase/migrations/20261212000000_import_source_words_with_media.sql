-- ایمپورت دسته‌ای واژه‌ها + اتصال به مدیا با فیلد name (فقط مدیاهای همان منبع)
-- p_rows: [{row, en, fa, level, sense, example, example_fa, media_names: [..]}]
-- هر ردیف در یک sub-transaction است؛ خطای یک ردیف بقیه را متوقف نمی‌کند.
create or replace function public.import_source_words_with_media(p_source_id bigint, p_rows jsonb)
    returns jsonb
    language plpgsql
    security invoker
    set search_path = public as
$$
declare
r          jsonb;
    v_word_id  bigint;
    v_media_id bigint;
    v_name     text;
    v_sense    text;
    v_pos      int;
    v_dup      boolean;
    v_imported int   := 0;
    v_skipped  int   := 0;
    v_errors   jsonb := '[]'::jsonb;
begin
    if not is_admin() then
        raise exception 'forbidden' using errcode = '42501';
end if;

    if not exists (select 1 from sources where id = p_source_id and not deleted) then
        raise exception 'source not found' using errcode = 'P0002';
end if;

select coalesce(max(position), 0)
into v_pos
from source_words
where source_id = p_source_id
  and not deleted;

for r in select * from jsonb_array_elements(p_rows)
                           loop
begin
                v_sense := nullif(btrim(r ->> 'sense'), '');

                -- تکراری: en در همین منبع هست (با هر sense)
select w.id
into v_word_id
from source_words sw
         join words w on w.id = sw.word_id
where sw.source_id = p_source_id
  and not sw.deleted
  and not w.deleted
  and lower(w.en) = lower(r ->> 'en')
    limit 1;

v_dup := v_word_id is not null;

                if not v_dup then
select id
into v_word_id
from words
where not deleted
  and lower(en) = lower(r ->> 'en')
  and coalesce(sense, '') = coalesce(v_sense, '');

if v_word_id is null then
                        insert into words (en, sense, fa, level)
                        values (r ->> 'en', v_sense, r ->> 'fa', (r ->> 'level')::smallint)
                        returning id into v_word_id;
end if;

                    v_pos := v_pos + 1;
insert into source_words (source_id, word_id, position, example, example_fa)
values (p_source_id, v_word_id, v_pos,
        nullif(r ->> 'example', ''), nullif(r ->> 'example_fa', ''))
    on conflict (source_id, word_id) do update
                                            set deleted    = false,
                                            position   = excluded.position,
                                            example    = excluded.example,
                                            example_fa = excluded.example_fa;
end if;

                -- اتصال به مدیا (برای واژه‌های تکراری هم انجام می‌شود تا اجرای دوباره idempotent باشد)
for v_name in
select nullif(btrim(x), '')
from jsonb_array_elements_text(coalesce(r -> 'media_names', '[]'::jsonb)) x
    loop
                        continue when v_name is null;

select id
into v_media_id
from media
where name = v_name
  and source_id = p_source_id
  and deleted_at is null;

if v_media_id is null then
                            v_errors := v_errors || jsonb_build_array(jsonb_build_object(
                                    'row', r -> 'row',
                                    'reason', 'مدیا با نام «' || v_name || '» در این منبع پیدا نشد'));
else
                            insert into media_words (media_id, word_id)
                            values (v_media_id, v_word_id)
                            on conflict (media_id, word_id) do nothing;
end if;
end loop;

                if v_dup then
                    v_skipped := v_skipped + 1;
else
                    v_imported := v_imported + 1;
end if;
exception
                when others then
                    v_errors := v_errors || jsonb_build_array(jsonb_build_object(
                            'row', r -> 'row', 'reason', sqlerrm));
end;
end loop;

return jsonb_build_object('imported', v_imported, 'skipped', v_skipped, 'errors', v_errors);
end
$$;

revoke all on function public.import_source_words_with_media(bigint, jsonb) from public, anon;
grant execute on function public.import_source_words_with_media(bigint, jsonb) to authenticated;