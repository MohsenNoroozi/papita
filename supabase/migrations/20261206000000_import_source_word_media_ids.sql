-- ایمپورت واژه‌ها همراه با اتصال مدیاهای معرفی‌شده در ستون media_ids
create or replace function import_source_words(p_source_id bigint, p_rows jsonb) returns jsonb
    language plpgsql
    security invoker as
$$
declare
    r             jsonb;
    v_word_id     bigint;
    v_media_id    bigint;
    v_media_ref   text;
    v_sense       text;
    v_pos         int;
    v_imported    int := 0;
    v_skipped     int := 0;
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
            -- اگر en در این منبع هست (با هر sense)، نادیده بگیر؛ تکرارهای داخل فایل هم همین‌جا رد می‌شوند
            if exists (select 1
                       from source_words sw
                                join words w on w.id = sw.word_id
                       where sw.source_id = p_source_id
                         and not sw.deleted
                         and not w.deleted
                         and lower(w.en) = lower(r ->> 'en')) then
                v_skipped := v_skipped + 1;
                continue;
            end if;

            v_sense := nullif(r ->> 'sense', '');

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

            -- ابتدا تطبیق عنوان نرمال‌شده و سپس، در نبود آن، شناسهٔ عددی
            for v_media_ref in
                select nullif(btrim(value), '')
                from unnest(string_to_array(coalesce(r ->> 'media_ids', ''), ';')) as refs(value)
                where nullif(btrim(value), '') is not null
                loop
                    v_media_id := null;

                    select m.id
                    into v_media_id
                    from media m
                    where m.source_id = p_source_id
                      and m.deleted_at is null
                      and regexp_replace(lower(m.title), '[[:space:][:punct:]]', '', 'g')
                          = regexp_replace(lower(v_media_ref), '[[:space:][:punct:]]', '', 'g')
                    order by m.id
                    limit 1;

                    if v_media_id is null and v_media_ref ~ '^[0-9]+$' then
                        select m.id
                        into v_media_id
                        from media m
                        where m.id = v_media_ref::bigint
                          and m.source_id = p_source_id
                          and m.deleted_at is null;
                    end if;

                    if v_media_id is not null then
                        insert into media_words (media_id, word_id)
                        values (v_media_id, v_word_id)
                        on conflict (media_id, word_id) do nothing;
                    end if;
                end loop;

            v_imported := v_imported + 1;
        end loop;

    return jsonb_build_object('imported', v_imported, 'skipped', v_skipped);
end
$$;
