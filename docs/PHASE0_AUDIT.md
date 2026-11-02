# VortexGram — Phase 0 Audit Report

## 1. Repository Overview

### Stack
- **Backend**: Node.js + Express 4 + WebSocket (ws) + PostgreSQL (pg)
- **Frontend**: Vanilla JS SPA (no framework), HTML/CSS
- **DB**: Embedded PostgreSQL (dev) / PostgreSQL (prod)
- **Storage**: Local uploads + optional Cloudflare R2
- **Auth**: Session tokens (scrypt password hashing)
- **AI**: Multi-provider chain (Groq/OpenRouter/Gemini) with quotas
- **Tests**: Node test runner (db, forward, security) + Playwright E2E

### File Structure
- `server.js` (299KB) — Monolithic server: routes, WebSocket handlers, DB layer
- `public/app.js` (677KB) — Monolithic client SPA
- `public/style.css` (202KB) — All styles
- `public/group-settings.js` (123KB) — Group/channel info & settings
- `public/group-settings.css` (30KB) — Group settings styles
- `public/telegram-tokens.css` (8.5KB) — Telegram fidelity tokens (new)
- `public/tg/group-info.js` (13KB) — New group info screen (new)
- `server/` — ai-provider, ai-features, bots, search-util, link-fetch
- `tests/` — 10 test files (node + playwright)

### Feature Set (Shipped)
- Chat: text, image, video, voice, file, sticker, GIF, album, poll, checklist, location
- Groups & channels with roles, permissions, invite links, admin logs
- User profiles, saved messages, bookmarks
- AI: translation, transcription, summaries, writing helper, smart search
- Voice: recording, playback speed, skip, waveform scrubbing
- Composer: markdown, AI helper, translate-before-send, draft sync
- Offline: outbox queue, idempotent retries
- PWA: service worker, offline support
- Settings: themes, privacy, notifications, data saver

## 2. Security Issues Found

### Critical
1. **XSS in formatText** — `VXSanitize.formatText` handles markdown but needs verification for all input paths
2. **No CSP on inline scripts** — `index.html` has inline `<script>` tags
3. **Upload validation** — Need to verify file type/size validation on server side
4. **Session token in URL** — Some WebSocket connections pass token in query params
5. **Rate limiting** — Present but inconsistent across endpoints

### Medium
1. **CORS** — Need to verify CORS configuration
2. **SQL injection** — Using parameterized queries (good), but some dynamic queries exist
3. **Path traversal** — Upload paths need validation
4. **Admin endpoints** — Need to verify all admin routes check `isAdmin`

### Low
1. **Error messages** — Some leak internal details
2. **Logging** — Sensitive data might be logged

## 3. Visual/UI Issues

### High Priority
1. **Glassmorphism inconsistency** — Some screens still use blur/glass (fixed in group-settings.css)
2. **Font weights** — 600/700 used in many places (should be 500 max per Telegram spec)
3. **Spacing** — Inconsistent padding/margins across screens
4. **Color tokens** — Not centralized; hardcoded colors throughout
5. **Mobile responsiveness** — Some screens not fully responsive

### Medium Priority
1. **Icon consistency** — Mix of Lucide and custom icons
2. **Animation performance** — Some animations not 60fps
3. **Dark/light theme** — Incomplete theme switching
4. **RTL** — Mostly correct but some directional icons not mirrored

### Low Priority
1. **Empty states** — Inconsistent styling
2. **Loading states** — Some screens lack proper loading indicators
3. **Error states** — Inconsistent error display

## 4. Architecture Issues

### Critical
1. **Monolithic files** — `server.js` (299KB) and `app.js` (677KB) are too large
2. **No module system** — Everything in global scope
3. **No build step** — No bundler, no tree-shaking
4. **No TypeScript** — Type safety missing

### Medium
1. **State management** — Global `state` object, no reactive updates
2. **CSS organization** — Multiple CSS files with overlapping rules
3. **API consistency** — Mix of REST and WebSocket, inconsistent error formats

### Low
1. **No documentation** — Limited API documentation
2. **No CI/CD** — No automated testing pipeline

## 5. Performance Issues

1. **Large bundle sizes** — app.js is 677KB, no code splitting
2. **No lazy loading** — All features loaded upfront
3. **DOM manipulation** — Direct DOM manipulation, no virtual DOM
4. **Image loading** — Some images not lazy-loaded
5. **WebSocket reconnection** — Basic reconnection, no exponential backoff (added recently)

## 6. Roadmap (Phase 1-8)

### Phase 1: Design System & Theme
- Complete the telegram-tokens.css with all primitives
- Remove all glass/blur/gradient/shadow from all screens
- Implement consistent font weights (500 max)
- Add CSS variables for all colors
- Implement light/dark/AMOLED themes properly

### Phase 2: Chat & Messages
- Rebuild chat list with proper Telegram styling
- Implement message bubbles with all formatting
- Add reply/forward/edit/delete/copy/pin/select
- Implement reactions, link preview, mentions
- Add voice messages with waveform
- Implement stickers/GIF/emoji panel
- Add scheduled/silent messages, auto-delete, drafts

### Phase 3: Media & Player
- Image viewer with zoom/swipe/download
- Video player with controls
- Image editor (crop, rotate, filter, text, draw)
- Media upload with progress, cancel, resume
- Album support

### Phase 4: Profile
- User profile with avatar, name, username, bio, phone, birthday, status
- Contact profile with shared media/files/links/music/voice/groups
- Edit profile with avatar crop and live preview
- QR code generation

### Phase 5: Groups
- Group creation, invite links, roles, permissions
- Member management, ban/mute, admin logs
- Pinned messages, rules, topics, polls
- Group settings (name, avatar, description, type, history, reactions, anti-spam)

### Phase 6: Channels
- Channel creation, admin-only posting, view counter
- Reactions, comments (discussion group), admin signature
- Channel analytics, scheduled posts
- Protected content, forward restrictions

### Phase 7: Settings (each category as separate page)
- Account & profile
- Privacy & security (last seen, photo, phone, groups, forward, app lock, 2FA, sessions, blocked)
- Notifications (per chat/group/channel, sound, preview, badge)
- Data & storage (auto-download, cache, network usage)
- Appearance (theme, color, text size, bubble corners, wallpaper, animations)
- Language
- Folders
- Devices
- Auto-cleanup policy
- Help & support
- About

### Phase 8: Performance, Testing, Security, Polish
- Code splitting and lazy loading
- Comprehensive test suite
- Security audit and hardening
- Performance optimization
- Final polish and bug fixes

## 7. Immediate Security Recommendations

1. **Add CSP headers** to prevent XSS
2. **Validate all file uploads** server-side (type, size, content)
3. **Rate limit all endpoints** consistently
4. **Audit admin endpoints** for proper authorization
5. **Sanitize all user input** before rendering
6. **Use httpOnly cookies** for session tokens (not localStorage)
7. **Add CSRF protection** for state-changing requests
8. **Implement proper logging** without sensitive data
9. **Add input validation** on all API endpoints
10. **Review WebSocket authentication** for token leakage

## 8. Files to Modify (Priority Order)

1. `public/style.css` — Remove glass/blur/gradient/shadow, implement flat design
2. `public/app.js` — Break into modules, implement new features
3. `server.js` — Security hardening, input validation
4. `public/group-settings.css` — Already partially fixed
5. `public/group-settings.js` — Rebuild with new primitives
6. `public/index.html` — Add new script/style references
7. `tests/` — Add comprehensive tests

## 9. Estimated Effort

- Phase 1 (Design System): 2-3 days
- Phase 2 (Chat & Messages): 3-4 days
- Phase 3 (Media & Player): 2-3 days
- Phase 4 (Profile): 1-2 days
- Phase 5 (Groups): 2-3 days
- Phase 6 (Channels): 1-2 days
- Phase 7 (Settings): 2-3 days
- Phase 8 (Polish): 2-3 days

**Total: ~16-23 days of focused development**
