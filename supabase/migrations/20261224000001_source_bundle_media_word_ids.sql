-- دریافت کامل اطلاعات یک منبع برای استفاده آفلاین:
-- collection والد، خود منبع، سایر منابع همان collection (فقط شناسه/عنوان/تصویر)، واژه‌ها و مدیاها.
-- شناسه کلمات هر مدیا همراه مجموعه دریافت می‌شود.
-- عبارت‌ها (phrases) همراه فایل هر مدیا در اپ دانلود می‌شوند (mediaStore)، تا حجم یک ردیف AsyncStorage زیاد نشود.
-- اگر منبع وجود نداشته باشد یا حذف شده باشد، null برمی‌گردد.
create or replace function public.get_source_bundle(p_source_id bigint)
    returns jsonb
    language sql
    stable security invoker as
$$
select jsonb_build_object(
               'collection', (select jsonb_build_object('id', c.id, 'title', c.title)
                              from public.collections c
                              where c.id = s.collection_id
                                and not c.deleted),
               'source', jsonb_build_object(
                       'id', s.id, 'title', s.title, 'image_url', s.image_url,
                       'collectionId', s.collection_id, 'position', s.position),
               'siblings', coalesce((select jsonb_agg(jsonb_build_object(
                                                              'id', x.id, 'title', x.title, 'image_url', x.image_url,
                                                              'collectionId', x.collection_id, 'position', x.position)
                                                      order by x.position, x.id)
                                     from public.sources x
                                     where not x.deleted
                                       and (x.id = s.id or
                                            (s.collection_id is not null and x.collection_id = s.collection_id))),
                                    '[]'::jsonb),
               'words', coalesce((select jsonb_agg(jsonb_build_object(
                                                           'id', w.id, 'en', w.en, 'sense', w.sense, 'fa', w.fa,
                                                           'level', w.level,
                                                           'position', sw.position, 'example', sw.example, 'exampleFa',
                                                           sw.example_fa)
                                                   order by sw.position, w.id)
                                  from public.source_words sw
                                           join public.words w on w.id = sw.word_id
                                  where sw.source_id = s.id
                                    and not sw.deleted
                                    and not w.deleted),
                                 '[]'::jsonb),
               'media', coalesce((select jsonb_agg(jsonb_build_object(
                                                           'id', m.id, 'type', m.type, 'name', m.name, 'title', m.title,
                                                           'description', m.description, 'wordIds', public.word_ids(m),
                                                           'thumbnail_url', m.thumbnail_url, 'position', m.position)
                                                   order by m.position, m.id)
                                  from public.media m
                                  where m.source_id = s.id
                                    and m.deleted_at is null),
                                 '[]'::jsonb)
       )
from public.sources s
where s.id = p_source_id
  and not s.deleted;
$$;

revoke all on function public.get_source_bundle(bigint) from public, anon;
grant execute on function public.get_source_bundle(bigint) to authenticated;


