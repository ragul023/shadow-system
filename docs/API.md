# SHADOW SYSTEM — REST API Reference

All responses follow the standard envelope:
- Success: `{ "ok": true, "data": ... }`
- Error: `{ "ok": false, "error": { "code": "...", "message": "...", "details"?: ... } }`

Mutating requests (`POST`, `PATCH`, `PUT`, `DELETE`) require an authenticated HttpOnly session cookie (`shadow_session`) and `X-CSRF-Token` header.

## Endpoints

- **Auth**: `GET /api/auth/config`, `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/password` *(authenticated; CSRF protected)*, `GET /api/auth/me`, `GET /api/auth/csrf`, `POST /api/auth/logout`

Registration and login accept an email and password; registration also requires a `displayName` and accepts `setupToken` for initial/private owner registration. Passwords must be 12–128 characters. Password hashes use scrypt. Registration is restricted by `REGISTRATION_OPEN`, `OWNER_EMAIL`, and `OWNER_SETUP_TOKEN` settings described in the README.
- **Profile & Hunter**: `GET/PATCH /api/profile`, `GET/PATCH /api/hunter`, `GET /api/stats`, `POST /api/stats/correct`, `GET /api/ranks`, `PATCH /api/ranks/:code`
- **Life & Goals**: `GET/POST/PATCH/DELETE /api/categories`, `GET/POST/DELETE /api/goals`, `POST /api/goals/:goalId/milestones`, `POST /api/goals/milestones/:milestoneId/complete`
- **Campaigns & Projects**: `GET/POST/DELETE /api/campaigns`, `PATCH /api/campaigns/chapters/:chapterId`, `GET/POST/PATCH /api/projects`
- **Quests & Habits**: `GET/POST/PATCH/DELETE /api/quests`, `GET /api/quests/daily-board`, `POST /api/quests/:id/complete`, `POST /api/quests/:id/duplicate`, `GET/POST/DELETE /api/habits`, `POST /api/habits/:id/check-in`
- **Timers & Evidence**: `GET /api/activities`, `POST /api/activities/start`, `POST /api/activities/:id/{pause,resume,stop}`, `POST /api/activities/evidence`
- **RPG Encounters & Gear**: `GET /api/dungeons`, `POST /api/dungeons/:id/enter`, `POST /api/dungeons/runs/:runId/advance`, `GET /api/bosses`, `POST /api/bosses/:id/victory`, `GET /api/inventory`, `POST /api/inventory/acquire/:itemId`, `POST /api/inventory/:userInventoryId/upgrade`, `GET /api/equipment`, `POST /api/equipment/equip/:userInventoryId`, `DELETE /api/equipment/:slotCode`, `GET /api/army`, `GET/POST /api/world`, `GET /api/world/:id`
- **Intelligence, Analytics & Sync**: `GET /api/analytics/overview`, `GET /api/achievements`, `GET /api/assets`, `POST /api/assets/:slotKey`, `GET /api/assets/file/:storedName`, `DELETE /api/assets/:slotKey`, `GET /api/notifications`, `POST /api/notifications/:id/read`, `POST /api/notifications/read-all`, `GET /api/ai/status`, `GET /api/ai/conversations`, `POST /api/ai/chat`, `POST /api/ai/suggestions/:messageId/{approve,dismiss}`, `POST /api/sync/batch`, `GET/PATCH /api/settings`, `GET /api/backup/export.{json,csv}`
