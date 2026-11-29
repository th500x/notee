ALTER TABLE life_entries
  MODIFY COLUMN media_bundle_type ENUM('none','photos','video','document','mixed') NOT NULL DEFAULT 'none';

ALTER TABLE life_entry_media
  ADD COLUMN slot_index TINYINT UNSIGNED NOT NULL DEFAULT 0 AFTER media_type;
