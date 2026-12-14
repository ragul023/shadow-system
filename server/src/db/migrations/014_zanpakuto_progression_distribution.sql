-- Distribute Zanpakuto shop unlocks across the Bleach progression in release
-- order and relative power. Most blades remain Gold purchases after their
-- rank gate; Ichigo's final True Bankai remains a progression-only reward.
WITH zanpakuto AS (
  SELECT id, code, catalog_metadata,
         catalog_metadata->>'release_form' AS release_form,
         catalog_metadata->>'wielder' AS wielder,
         COALESCE((catalog_metadata->>'power_rating')::integer, 0) AS power_rating
  FROM inventory_items
  WHERE slot_code = 'zanpakuto'
    AND (code LIKE 'zs\_%' ESCAPE '\' OR code LIKE 'zsh\_%' ESCAPE '\'
         OR code LIKE 'zbk\_%' ESCAPE '\' OR code = 'bleach_true_zangetsu_final')
), grouped AS (
  SELECT *,
    CASE
      WHEN code = 'bleach_true_zangetsu_final' THEN 'final_reward'
      WHEN release_form = 'True Bankai' THEN 'final_reward'
      WHEN release_form = 'Shin-uchi' THEN 'shin_uchi'
      WHEN release_form = 'True Shikai' THEN 'true_shikai'
      WHEN release_form = 'Sealed form' THEN 'sealed'
      WHEN release_form = 'Bankai' THEN 'bankai'
      WHEN release_form = 'Shikai' AND wielder = 'Ichigo Kurosaki' THEN 'ichigo_shikai'
      WHEN release_form = 'Shikai' THEN 'shikai'
      ELSE NULL
    END AS unlock_group
  FROM zanpakuto
), ranked AS (
  SELECT *,
    ROW_NUMBER() OVER (PARTITION BY unlock_group ORDER BY power_rating, code) AS item_position,
    COUNT(*) OVER (PARTITION BY unlock_group) AS group_size
  FROM grouped
  WHERE unlock_group IS NOT NULL
), assignments AS (
  SELECT id, code, unlock_group,
    CASE unlock_group
      WHEN 'final_reward' THEN 13
      WHEN 'shin_uchi' THEN 13
      WHEN 'true_shikai' THEN 10
      WHEN 'ichigo_shikai' THEN 1
      WHEN 'sealed' THEN 1 + FLOOR(((item_position - 1) * 6.0) / group_size)::integer
      WHEN 'shikai' THEN 2 + FLOOR(((item_position - 1) * 11.0) / group_size)::integer
      WHEN 'bankai' THEN 5 + FLOOR(((item_position - 1) * 8.0) / group_size)::integer
    END AS required_rank_order
  FROM ranked
)
UPDATE inventory_items item
SET required_rank_order = assignment.required_rank_order,
    unlock_condition = 'Reach ' || rank.name || ' rank',
    catalog_metadata = jsonb_set(
      COALESCE(item.catalog_metadata, '{}'::jsonb),
      '{rank_name}',
      to_jsonb(rank.name),
      TRUE
    ),
    acquisition_mode = CASE
      WHEN assignment.unlock_group = 'final_reward' THEN 'progression_reward'
      ELSE 'coins'
    END
FROM assignments assignment
JOIN hunter_ranks rank ON rank.tier_order = assignment.required_rank_order
WHERE item.id = assignment.id;
