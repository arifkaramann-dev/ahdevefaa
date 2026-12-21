-- Uygulamanın kullandığı ama izni hiç verilmemiş tablolar ve sütunlar.
-- Satır kuralları (RLS) aynen geçerlidir: herkes yalnızca kendi satırını yazar.

-- "Varsa güncelle" (upsert) yazımı, anahtar sütunlarda da güncelleme izni ister.
-- Politikaların with check koşulu user_id'nin başkasına çevrilmesini engeller.
grant update (user_id) on public.prayer_entries, public.self_reflections to authenticated;
grant update (user_id, wird_id) on public.wird_logs to authenticated;

-- Kaydedilen paylaşımlar, engellenenler, arşivlenen mektuplar.
revoke all on public.post_saves, public.user_blocks, public.letter_archives, public.media_files from anon, authenticated;
grant select, insert, delete on public.post_saves, public.user_blocks, public.letter_archives to authenticated;

-- Mesajlara eklenen dosyaların kaydı.
grant select on public.media_files to authenticated;
grant insert (owner_id, path, mime_type, size_bytes) on public.media_files to authenticated;
