-- Update per-user path image selections after the bundled PNG art moved to WebP.
UPDATE user_dungeon_path_images
SET image_path = regexp_replace(image_path, '\.png$', '.webp', 'i'),
    updated_at = NOW()
WHERE image_path ~* '\.png$'
  AND image_path LIKE 'Gemini_Generated_Image_%';
