-- مدیای نمونه برای منبع ۱۴ و ۱۵ (فایل‌ها واقعاً در Storage وجود ندارند؛ فقط مسیرهای نمونه‌اند)
insert into media (id, source_id, type, name, title, description, storage_path, thumbnail_url, position)
    overriding system value
values (1, 14, 'audio', 'lesson-14-audio', 'Action Boy can run! - Audio', 'فایل صوتی درس ۱۴', 'sources/14/lesson-14.mp3', null, 1),
       (2, 14, 'video', 'lesson-14-video', 'Action Boy can run! - Video', 'ویدیوی آموزشی درس ۱۴', 'sources/14/lesson-14.mp4', 'sources/14/lesson-14.jpg', 2),
       (3, 15, 'audio', 'lesson-15-audio', 'Let''s play ball! - Audio', 'فایل صوتی درس ۱۵', 'sources/15/lesson-15.mp3', null, 1);

select setval(pg_get_serial_sequence('media', 'id'), (select max(id) from media));

-- پیش‌فرض: همهٔ واژه‌های منبع برای مدیای نمونه مرتبط هستند
insert into media_words (media_id, word_id)
select m.id, sw.word_id
from media m
join source_words sw on sw.source_id = m.source_id and not sw.deleted
where m.id in (1, 2, 3) and m.deleted_at is null
on conflict (media_id, word_id) do nothing;
