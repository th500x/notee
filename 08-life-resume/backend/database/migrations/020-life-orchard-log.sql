ALTER TABLE life_profiles
  ADD COLUMN orchard_log_enabled TINYINT(1) NOT NULL DEFAULT 0
    COMMENT '1=主页显示果树日志标签'
    AFTER default_entry_series_id,
  ADD COLUMN default_timeline_kind ENUM('series','orchard') NOT NULL DEFAULT 'series'
    COMMENT '主页默认标签；series 时看 default_entry_series_id'
    AFTER orchard_log_enabled;

CREATE TABLE life_orchard_regions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  account_id CHAR(4) NOT NULL,
  name VARCHAR(32) NOT NULL,
  sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_orchard_region_name (account_id, name),
  KEY idx_orchard_region_account (account_id, sort_order, id),
  CONSTRAINT fk_orchard_regions_profile FOREIGN KEY (account_id)
    REFERENCES life_profiles (account_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE life_orchard_trees (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  account_id CHAR(4) NOT NULL,
  region_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(32) NOT NULL,
  quantity INT UNSIGNED NULL,
  size_text VARCHAR(64) NULL,
  note VARCHAR(500) NULL,
  fertilizer_plan VARCHAR(2000) NULL,
  sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_orchard_tree_name (region_id, name),
  KEY idx_orchard_tree_account (account_id, region_id, sort_order, id),
  CONSTRAINT fk_orchard_trees_region FOREIGN KEY (region_id)
    REFERENCES life_orchard_regions (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE life_orchard_fertilizer_dates (
  tree_id BIGINT UNSIGNED NOT NULL,
  fertilized_on DATE NOT NULL,
  PRIMARY KEY (tree_id, fertilized_on),
  CONSTRAINT fk_orchard_dates_tree FOREIGN KEY (tree_id)
    REFERENCES life_orchard_trees (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
