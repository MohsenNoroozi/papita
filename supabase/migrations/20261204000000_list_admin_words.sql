drop function if exists list_admin_words(integer, integer, text, text, text, smallint);

create or replace function list_admin_words(
    p_page integer default 1,
    p_page_size integer default 50,
    p_sort text default 'en',
    p_direction text default 'asc',
    p_query text default null,
    p_level smallint default null,
    p_source_id bigint default null
)
returns jsonb language plpgsql stable security invoker set search_path = public as $$
declare
    v_page integer := greatest(coalesce(p_page, 1), 1);
    v_page_size integer := case when p_page_size in (25, 50, 100, 200) then p_page_size else 50 end;
    v_sort text := case when p_sort in ('en', 'fa', 'sense', 'level', 'sourceCount') then p_sort else 'en' end;
    v_direction text := case when lower(p_direction) = 'desc' then 'desc' else 'asc' end;
    v_query text := nullif(btrim(p_query), '');
    v_total bigint;
    v_rows jsonb;
    v_sources jsonb;
begin
    select count(*) into v_total from words w
    where not w.deleted
      and (p_level is null or w.level = p_level)
      and (p_source_id is null or exists (
          select 1 from source_words sw join sources s on s.id = sw.source_id and not s.deleted
          where sw.word_id = w.id and sw.source_id = p_source_id and not sw.deleted
      ))
      and (v_query is null or w.en ilike '%' || v_query || '%'
           or w.fa ilike '%' || v_query || '%' or coalesce(w.sense, '') ilike '%' || v_query || '%');

    select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title) order by c.title nulls last, s.title, s.id), '[]'::jsonb)
      into v_sources
    from sources s left join collections c on c.id = s.collection_id and not c.deleted where not s.deleted;

    select coalesce(jsonb_agg(row_data), '[]'::jsonb) into v_rows from (
      select jsonb_build_object('id', w.id, 'en', w.en, 'fa', w.fa, 'sense', w.sense, 'level', w.level,
        'source_count', coalesce(src.source_count, 0), 'sources', coalesce(src.sources, '[]'::jsonb)) as row_data
      from words w
      left join lateral (
        select count(*)::integer as source_count,
          jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'collectionTitle', c.title,
            'example', sw.example, 'exampleFa', sw.example_fa) order by c.title nulls last, s.title, s.id) as sources
        from source_words sw join sources s on s.id = sw.source_id and not s.deleted
        left join collections c on c.id = s.collection_id and not c.deleted
        where sw.word_id = w.id and not sw.deleted
      ) src on true
      where not w.deleted
        and (p_level is null or w.level = p_level)
        and (p_source_id is null or exists (
          select 1 from source_words sw join sources s on s.id = sw.source_id and not s.deleted
          where sw.word_id = w.id and sw.source_id = p_source_id and not sw.deleted
        ))
        and (v_query is null or w.en ilike '%' || v_query || '%'
          or w.fa ilike '%' || v_query || '%' or coalesce(w.sense, '') ilike '%' || v_query || '%')
      order by
          case when v_sort = 'en' and v_direction = 'asc' then w.en end nulls last,
          case when v_sort = 'en' and v_direction = 'desc' then w.en end desc nulls last,
          case when v_sort = 'fa' and v_direction = 'asc' then w.fa end nulls last,
          case when v_sort = 'fa' and v_direction = 'desc' then w.fa end desc nulls last,
          case when v_sort = 'sense' and v_direction = 'asc' then w.sense end nulls last,
          case when v_sort = 'sense' and v_direction = 'desc' then w.sense end desc nulls last,
          case when v_sort = 'level' and v_direction = 'asc' then w.level end nulls last,
          case when v_sort = 'level' and v_direction = 'desc' then w.level end desc nulls last,
          case when v_sort = 'sourceCount' and v_direction = 'asc' then coalesce(src.source_count, 0) end,
          case when v_sort = 'sourceCount' and v_direction = 'desc' then coalesce(src.source_count, 0) end desc,
          w.en collate "C", w.id
      limit v_page_size offset (v_page - 1) * v_page_size
    ) page_rows;
    return jsonb_build_object('total', v_total, 'page', v_page, 'page_size', v_page_size, 'rows', v_rows, 'sources', v_sources);
end;
$$;

create or replace function delete_word_completely(p_id bigint)
returns void language plpgsql security invoker set search_path = public as $$
begin
    if not exists (select 1 from words where id = p_id) then
        raise exception 'word not found' using errcode = 'P0002';
    end if;
    delete from user_progress where word_id = p_id;
    delete from source_words where word_id = p_id;
    delete from words where id = p_id;
end;
$$;

revoke all on function list_admin_words(integer, integer, text, text, text, smallint, bigint) from public, anon;
grant execute on function list_admin_words(integer, integer, text, text, text, smallint, bigint) to authenticated;
revoke all on function delete_word_completely(bigint) from public, anon;
grant execute on function delete_word_completely(bigint) to authenticated;
