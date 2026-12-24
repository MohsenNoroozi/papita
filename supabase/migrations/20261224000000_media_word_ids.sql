-- Computed field exposed by PostgREST when selecting media.word_ids.
create or replace function public.word_ids(p_media public.media)
    returns bigint[]
    language sql
    stable
    security invoker
    set search_path = ''
as $$
    select coalesce(array_agg(mw.word_id order by mw.word_id), '{}'::bigint[])
    from public.media_words mw
    where mw.media_id = (p_media).id;
$$;

revoke all on function public.word_ids(public.media) from public, anon;
grant execute on function public.word_ids(public.media) to authenticated;

