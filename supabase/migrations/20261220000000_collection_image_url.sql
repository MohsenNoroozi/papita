alter table public.collections
    add column if not exists image_url text;

-- Keep the incremental mobile catalog payload in sync with source images.
create or replace function public.catalog_changes(since timestamptz)
    returns jsonb
    language sql
    stable security invoker as
$$
select jsonb_build_object(
    'collections', coalesce((select jsonb_agg(jsonb_build_object(
        'id', id, 'title', title, 'image_url', image_url,
        'updatedAt', updated_at,
        'deletedAt', case when deleted then updated_at end))
        from public.collections where updated_at > since), '[]'::jsonb),
    'sources', coalesce((select jsonb_agg(jsonb_build_object(
        'id', id, 'title', title, 'collectionId', collection_id, 'position', position,
        'image_url', image_url,
        'updatedAt', updated_at,
        'deletedAt', case when deleted then updated_at end))
        from public.sources where updated_at > since), '[]'::jsonb),
    'words', coalesce((select jsonb_agg(jsonb_build_object(
        'id', id, 'en', en, 'sense', sense, 'fa', fa, 'level', level,
        'updatedAt', updated_at,
        'deletedAt', case when deleted then updated_at end))
        from public.words where updated_at > since), '[]'::jsonb),
    'sourceWords', coalesce((select jsonb_agg(jsonb_build_object(
        'sourceId', source_id, 'wordId', word_id, 'position', position,
        'example', example, 'exampleFa', example_fa,
        'updatedAt', updated_at,
        'deletedAt', case when deleted then updated_at end))
        from public.source_words where updated_at > since), '[]'::jsonb),
    'nextSince', now() - interval '5 seconds'
);
$$;

revoke all on function public.catalog_changes(timestamptz) from public, anon;
grant execute on function public.catalog_changes(timestamptz) to authenticated;


