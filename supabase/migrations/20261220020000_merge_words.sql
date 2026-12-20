create function public.merge_words(p_target_id bigint, p_source_id bigint)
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

    -- Lock in a consistent order while moving the associations.
    perform id from words
    where id in (p_target_id, p_source_id) and not deleted
    order by id for update;
    if (select count(*) from words where id in (p_target_id, p_source_id) and not deleted) <> 2 then
        raise exception 'word not found' using errcode = 'P0002';
    end if;

    -- Prefer the target's active association. Restore it from the source
    -- association when only the source association is active.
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

    insert into user_progress (user_id, word_id, box, due, client_updated_ms, deleted, created_at, updated_at)
    select user_id, p_target_id, box, due, client_updated_ms, deleted, created_at, now()
    from user_progress where word_id = p_source_id
    on conflict (user_id, word_id) do nothing;
    delete from user_progress where word_id = p_source_id;
    delete from words where id = p_source_id;
end;
$$;

revoke all on function public.merge_words(bigint, bigint) from public, anon;
grant execute on function public.merge_words(bigint, bigint) to authenticated;
