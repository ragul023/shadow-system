import express from 'express';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import multer from 'multer';
import { env } from '../../config/env.js';
import { query } from '../../config/database.js';
import { requireAuth } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { generateRandomToken } from '../../utils/crypto.js';
import { AppError, asyncHandler, ok } from '../../utils/http.js';

export const ASSET_SLOTS = [
  {
    key: 'hq_monarch',
    label: 'Soul Society Command Hall',
    category: 'Headquarters',
    description: 'Main Soul Society illustration displayed on the Command Hall.',
    defaultUrl: '/assets/Bleach/ichigo-kurosaki-3840x2160-10531.webp',
    recommendedWidth: 1200,
    recommendedHeight: 760,
    minWidth: 800,
    minHeight: 500,
    aspectLabel: '16:10 Landscape',
    acceptedFormats: 'PNG, JPG, WEBP, SVG',
  },
  {
    key: 'hunter_loadout',
    label: 'Soul Reaper & Zanpakutō',
    category: 'Inventory',
    description: 'Soul Reaper artwork for the Inventory and Zanpakutō stage.',
    defaultUrl: '/assets/Bleach/rukia-kuchiki-3840x2160-10498.webp',
    recommendedWidth: 900,
    recommendedHeight: 900,
    minWidth: 500,
    minHeight: 500,
    aspectLabel: '1:1 Square',
    acceptedFormats: 'PNG (transparent recommended), WEBP, SVG, JPG',
  },
  {
    key: 'dungeon_gate',
    label: 'Hollow Incursion Background',
    category: 'Dungeons',
    description: 'Bleach atmosphere artwork shown on the Hollow Incursions screen.',
    defaultUrl: '/assets/Bleach/sosuke-aizen-black-3840x2160-14622.webp',
    recommendedWidth: 1200,
    recommendedHeight: 680,
    minWidth: 800,
    minHeight: 450,
    aspectLabel: '16:9 Widescreen',
    acceptedFormats: 'PNG, JPG, WEBP, SVG',
  },
  {
    key: 'boss_arena',
    label: 'Hollow Encounter Arena',
    category: 'Boss Battles',
    description: 'Dramatic Bleach artwork displayed during enemy encounter previews and victories.',
    defaultUrl: '/assets/Bleach/yhwach-bleach-5k-3840x2160-19886.jpg',
    recommendedWidth: 1200,
    recommendedHeight: 680,
    minWidth: 800,
    minHeight: 450,
    aspectLabel: '16:9 Widescreen',
    acceptedFormats: 'PNG, JPG, WEBP, SVG',
  },
  {
    key: 'world_realms',
    label: 'Soul Realms Background',
    category: 'World Map',
    description: 'Backdrop behind your interactive Soul Realm nodes.',
    defaultUrl: '/assets/Bleach/bleach-thousand-3840x2160-19311.jpg',
    recommendedWidth: 1200,
    recommendedHeight: 680,
    minWidth: 800,
    minHeight: 450,
    aspectLabel: '16:9 Widescreen',
    acceptedFormats: 'PNG, JPG, WEBP, SVG',
  },
  {
    key: 'shadow_army',
    label: 'Gotei 13 Division Banner',
    category: 'Gotei 13',
    description: 'Atmospheric Bleach artwork shown at the top of the Soul Reaper roster.',
    defaultUrl: '/assets/Bleach/ichigo-kurosaki-3840x2160-27177.jpg',
    recommendedWidth: 1200,
    recommendedHeight: 680,
    minWidth: 800,
    minHeight: 450,
    aspectLabel: '16:9 Widescreen',
    acceptedFormats: 'PNG, JPG, WEBP, SVG',
  },
  {
    key: 'auth_backdrop',
    label: 'Soul Society Backdrop',
    category: 'Theme Background',
    description: 'Optional full-bleed background image for Sign In and Opening sequence screens.',
    defaultUrl: '',
    recommendedWidth: 1600,
    recommendedHeight: 900,
    minWidth: 1000,
    minHeight: 560,
    aspectLabel: '16:9 Widescreen',
    acceptedFormats: 'PNG, JPG, WEBP, SVG',
  },
  {
    key: 'hunter_avatar',
    label: 'Soul Reaper Portrait',
    category: 'Profile',
    description: 'Custom Hunter portrait badge displayed on your Hunter Status Screen.',
    defaultUrl: '',
    recommendedWidth: 512,
    recommendedHeight: 512,
    minWidth: 256,
    minHeight: 256,
    aspectLabel: '1:1 Square',
    acceptedFormats: 'PNG, JPG, WEBP, SVG',
  },
];

const SLOT_MAP = new Map(ASSET_SLOTS.map((s) => [s.key, s]));

export function validateSlotDimensions(slot, width, height) {
  if (!slot) return { valid: false, reason: 'Unknown asset slot.' };
  if (!width || !height) return { valid: true };
  if (width < slot.minWidth || height < slot.minHeight) {
    return {
      valid: false,
      reason: `Image is too small (${width}×${height}px). Minimum required for ${slot.label} is ${slot.minWidth}×${slot.minHeight}px (recommended ${slot.recommendedWidth}×${slot.recommendedHeight}px).`,
    };
  }
  return { valid: true };
}

const DESIGN_ASSETS_DIR = path.join(env.uploadDir, 'design-assets');
fs.mkdirSync(DESIGN_ASSETS_DIR, { recursive: true });

const ALLOWED_IMAGE_MIME = new Map([
  ['image/png', '.png'],
  ['image/jpeg', '.jpg'],
  ['image/webp', '.webp'],
  ['image/svg+xml', '.svg'],
]);

const uploadAsset = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, DESIGN_ASSETS_DIR),
    filename: (_req, file, cb) => {
      const ext = ALLOWED_IMAGE_MIME.get(file.mimetype) || '.bin';
      cb(null, `${Date.now()}-${generateRandomToken(10)}${ext}`);
    },
  }),
  limits: {
    fileSize: env.maxUploadMb * 1024 * 1024,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_MIME.has(file.mimetype)) {
      return cb(
        new AppError(400, 'INVALID_IMAGE_TYPE', 'Only PNG, JPG, WEBP, or SVG images are allowed.')
      );
    }
    return cb(null, true);
  },
});

const router = express.Router();
router.use(requireAuth, verifyCsrf);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      'SELECT * FROM design_assets WHERE user_id = $1 ORDER BY updated_at DESC',
      [req.auth.userId]
    );
    const bySlot = new Map(rows.map((r) => [r.slot_key, r]));

    const slots = ASSET_SLOTS.map((slot) => {
      const custom = bySlot.get(slot.key);
      return {
        ...slot,
        isCustom: Boolean(custom),
        activeUrl: custom ? `/api/assets/file/${custom.stored_name}` : slot.defaultUrl,
        customAsset: custom
          ? {
              id: custom.id,
              originalName: custom.original_name,
              mimeType: custom.mime_type,
              width: custom.width,
              height: custom.height,
              sizeBytes: Number(custom.size_bytes),
              updatedAt: custom.updated_at,
            }
          : null,
      };
    });

    return ok(res, { slots });
  })
);

router.post(
  '/:slotKey',
  (req, res, next) => {
    if (!SLOT_MAP.has(req.params.slotKey)) {
      return next(new AppError(404, 'UNKNOWN_ASSET_SLOT', 'Invalid asset slot key.'));
    }
    return next();
  },
  uploadAsset.single('file'),
  asyncHandler(async (req, res) => {
    const slot = SLOT_MAP.get(req.params.slotKey);
    const file = req.file;
    if (!file) {
      throw new AppError(400, 'NO_FILE', 'Select an image file to upload.');
    }

    const width = req.body.width ? Number(req.body.width) : null;
    const height = req.body.height ? Number(req.body.height) : null;

    const dimCheck = validateSlotDimensions(slot, width, height);
    if (!dimCheck.valid) {
      await fsp.unlink(file.path).catch(() => {});
      throw new AppError(400, 'INVALID_DIMENSIONS', dimCheck.reason);
    }

    const { rows: prevRows } = await query(
      'SELECT stored_name FROM design_assets WHERE user_id = $1 AND slot_key = $2',
      [req.auth.userId, slot.key]
    );

    const { rows } = await query(
      `INSERT INTO design_assets (user_id, slot_key, original_name, stored_name, mime_type, width, height, size_bytes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (user_id, slot_key) DO UPDATE SET
         original_name = EXCLUDED.original_name,
         stored_name = EXCLUDED.stored_name,
         mime_type = EXCLUDED.mime_type,
         width = EXCLUDED.width,
         height = EXCLUDED.height,
         size_bytes = EXCLUDED.size_bytes,
         updated_at = NOW()
       RETURNING *`,
      [
        req.auth.userId,
        slot.key,
        file.originalname.slice(0, 255),
        file.filename,
        file.mimetype,
        Number.isFinite(width) ? width : null,
        Number.isFinite(height) ? height : null,
        file.size,
      ]
    );

    const oldStored = prevRows[0]?.stored_name;
    if (oldStored && oldStored !== file.filename) {
      await fsp.unlink(path.join(DESIGN_ASSETS_DIR, path.basename(oldStored))).catch(() => {});
    }

    return ok(res, {
      slotKey: slot.key,
      activeUrl: `/api/assets/file/${rows[0].stored_name}`,
      asset: rows[0],
    });
  })
);

router.get(
  '/file/:storedName',
  asyncHandler(async (req, res) => {
    const safeName = path.basename(req.params.storedName);
    const { rows } = await query(
      'SELECT stored_name, mime_type FROM design_assets WHERE user_id = $1 AND stored_name = $2 LIMIT 1',
      [req.auth.userId, safeName]
    );
    const record = rows[0];
    if (!record) {
      throw new AppError(404, 'ASSET_NOT_FOUND', 'Design asset not found.');
    }

    const fullPath = path.join(DESIGN_ASSETS_DIR, path.basename(record.stored_name));
    if (!fs.existsSync(fullPath)) {
      throw new AppError(404, 'FILE_MISSING', 'Uploaded file missing on disk.');
    }

    res.setHeader('Content-Type', record.mime_type);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    if (record.mime_type === 'image/svg+xml') {
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
    }
    return res.sendFile(fullPath);
  })
);

router.delete(
  '/:slotKey',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      'DELETE FROM design_assets WHERE user_id = $1 AND slot_key = $2 RETURNING stored_name',
      [req.auth.userId, req.params.slotKey]
    );
    if (rows[0]?.stored_name) {
      await fsp
        .unlink(path.join(DESIGN_ASSETS_DIR, path.basename(rows[0].stored_name)))
        .catch(() => {});
    }
    return ok(res, { reset: true, slotKey: req.params.slotKey });
  })
);

export default router;
