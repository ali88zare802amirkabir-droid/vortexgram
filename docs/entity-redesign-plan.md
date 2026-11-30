# Entity information & editing — Phase 1/2 inspection plan

## Current implementations (evidence from source)

| Entity | Info panel | Editing | Backend |
|---|---|---|---|
| User | `public/tg/user-info.js` `openUserInfo()` — `.tg-panel-new` with hero avatar, quick actions, info rows, tabs, danger rows. Also `public/user-profile.js` (unused stub with fake buttons). | `edit` action currently calls `window.openProfile()` which reopens the **info** panel — no real editing. | `PATCH /api/user/me` (displayName, bio only); `POST /api/profile/username`; `POST /api/profile/bio`; `POST /api/profile/avatar`; `GET /api/user/:username`; privacy `GET/POST /api/user/privacy/:key`. |
| Group | `public/tg/group-info.js` `openGroupInfo()` — hero, quick actions, info, tabs, danger. `public/group-settings.js` old full settings panel. `public/components/GroupManagementPanel.js` new Telegram-style edit panel (Edit action wired). | Edit opens `GroupManagementPanel` with Save → `PATCH /api/groups/:id` + `PATCH /api/groups/:id/settings`; members/admins/invites/log have real endpoints. | Full group/settings/admins/invites/log/members/media endpoints exist. |
| Channel | Same `group-info.js` with `isCh` branch; channel-specific rows already present (signMessages, discussion, subscribers). | Same editing panel with channel-specific section. | Same group endpoints with `type:'channel'`. |
| Bot | No dedicated info panel. `GET /api/user/vortex_bot` returns bot public user; admin endpoints `GET/POST /api/admin/bots`, rotate/revoke keys. No bot commands endpoint, no bot profile edit for non-admin. | None. | Admin-only bot CRUD; no public bot-management API. |

## VortexGram visual system (must preserve)
- Glass cards: `rgba(255,255,255,.05)` + `backdrop-filter: blur(20px)`, border `rgba(255,255,255,.08)`.
- Surfaces: `#0D0D0F / #111115`, navy/purple gradient accents, violet `#7C5CFC` + cyan `#00D4FF`.
- Font: local Vazirmatn, RTL-first, 44–48px rows, 18px card radius, 250ms slide transitions.
- Icons: existing `#vxi-*` sprite, no emoji icons.
- Panels: `.tg-panel-new` side sheet (desktop) / bottom sheet (mobile), scrim, stagger animation.

## Telegram IA to reproduce (not a new design language)
- Hero avatar + name + status; quick action cards; info rows with separators; contextual edit button; tabs for shared media; danger row; back/close behavior.
- Distinct per entity: user = bio/username/phone-by-privacy; group = member count/permissions/invites; channel = subscribers/posting rights; bot = about + supported actions only.

## Backend reality / limitations
- First/last name are stored as one `displayName`; split-name editing is **not supported** by backend.
- Bot commands/about endpoint does **not** exist; bot info can only show public user data + admin-only management for admins.
- Invite-link expiry/usage-limit fields are not in current invite-link API (basic CRUD only).
- Phone visibility must follow existing server privacy rules; client must not bypass.

## Planned commits
1. docs only (this file)
2. profile info + real editing
3. group info + editing alignment
4. channel info + editing alignment
5. bot info (no fake actions)
6. cleanup report → **STOP for approval**
