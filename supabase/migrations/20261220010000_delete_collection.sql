create function public.delete_collection(p_id bigint) returns void
    language plpgsql
    security invoker as
$$
begin
    if not public.is_admin() then
        raise exception 'forbidden' using errcode = '42501';
    end if;
    perform 1 from public.collections where id = p_id and not deleted for update;
    if not found then
        raise exception 'collection not found' using errcode = 'P0002';
    end if;
    update public.sources set collection_id = null where collection_id = p_id;
    update public.collections set deleted = true where id = p_id;
end
$$;
