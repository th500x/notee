CREATE TABLE life_orchard_month_plans (
  tree_id BIGINT UNSIGNED NOT NULL,
  month TINYINT UNSIGNED NOT NULL COMMENT '1-12，每年相同',
  plan_text VARCHAR(2000) NOT NULL,
  PRIMARY KEY (tree_id, month),
  CONSTRAINT fk_orchard_month_plans_tree FOREIGN KEY (tree_id)
    REFERENCES life_orchard_trees (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE life_orchard_trees DROP COLUMN fertilizer_plan;
