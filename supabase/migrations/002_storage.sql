-- Supabase only. Local demo stores uploads in .data/uploads.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('portfolio','portfolio',true,8388608,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=true,file_size_limit=8388608,allowed_mime_types=array['image/jpeg','image/png','image/webp'];
-- Upload/delete goes through the authenticated admin server endpoint using service_role.
-- No anon/authenticated policies are created on storage.objects.
