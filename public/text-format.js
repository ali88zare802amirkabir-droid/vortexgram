// VORTEXGRAM - text formatting parser & safe renderer (Telegram-like).
// No innerHTML. All rendering uses createElement/textContent.
// CSP compliant: no inline scripts, no CDN.

(function (root) {
  'use strict';

  const ALLOWED_ENTITY_TYPES = new Set([
    'bold', 'italic', 'underline', 'strikethrough', 'spoiler',
    'code', 'pre', 'blockquote', 'text_link', 'url',
  ]);

  const MAX_TEXT_LENGTH = 4000;
  const MAX_ENTITIES = 100;
  const MAX_LINK_LENGTH = 2048;

  // ===== Parser: Markdown → { text, entities } =====
  function parseMarkdown(input) {
    if (!input || typeof input !== 'string') return { text: '', entities: [] };
    const raw = input.slice(0, MAX_TEXT_LENGTH);

    const entities = [];
    let plainText = '';

    function addEntity(type, offset, length, url) {
      if (length <= 0) return;
      if (entities.length >= MAX_ENTITIES) return;
      if (!ALLOWED_ENTITY_TYPES.has(type)) return;
      const e = { type, offset, length };
      if (type === 'text_link' && url) {
        e.url = sanitizeUrl(url);
        if (!e.url) return;
      }
      entities.push(e);
    }

    // Step 1: Find all markdown tokens
    const tokens = [];

    // Code blocks: ```lang\ncode```
    const codeBlockRe = /```([^\n]*)\n([\s\S]*?)```/g;
    let m;
    while ((m = codeBlockRe.exec(raw)) !== null) {
      tokens.push({ type: 'pre', start: m.index, end: m.index + m[0].length, content: m[2] });
    }

    // Inline code: `code`
    const inlineCodeRe = /`([^`\n]+)`/g;
    while ((m = inlineCodeRe.exec(raw)) !== null) {
      const inBlock = tokens.some(function(t) { return t.type === 'pre' && m.index >= t.start && m.index < t.end; });
      if (!inBlock) {
        tokens.push({ type: 'code', start: m.index, end: m.index + m[0].length, content: m[1] });
      }
    }

    // Links: [text](url)
    const linkRe = /\[([^\]]+)\]\(([^)]+)\)/g;
    while ((m = linkRe.exec(raw)) !== null) {
      const url = sanitizeUrl(m[2]);
      if (url) {
        tokens.push({ type: 'text_link', start: m.index, end: m.index + m[0].length, content: m[1], url: url });
      }
    }

    // Bold: **text** or __text__
    const boldRe = /\*\*(.+?)\*\*/g;
    while ((m = boldRe.exec(raw)) !== null) {
      tokens.push({ type: 'bold', start: m.index, end: m.index + m[0].length, content: m[1] });
    }
    const boldRe2 = /__(.+?)__/g;
    while ((m = boldRe2.exec(raw)) !== null) {
      tokens.push({ type: 'bold', start: m.index, end: m.index + m[0].length, content: m[1] });
    }

    // Italic: *text* (single)
    const italicRe = /(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)/g;
    while ((m = italicRe.exec(raw)) !== null) {
      tokens.push({ type: 'italic', start: m.index, end: m.index + m[0].length, content: m[1] });
    }

    // Strikethrough: ~~text~~
    const strikeRe = /~~(.+?)~~/g;
    while ((m = strikeRe.exec(raw)) !== null) {
      tokens.push({ type: 'strikethrough', start: m.index, end: m.index + m[0].length, content: m[1] });
    }

    // Spoiler: ||text||
    const spoilerRe = /\|\|(.+?)\|\|/g;
    while ((m = spoilerRe.exec(raw)) !== null) {
      tokens.push({ type: 'spoiler', start: m.index, end: m.index + m[0].length, content: m[1] });
    }

    // Blockquote: lines starting with >
    const lines = raw.split('\n');
    let lineOffset = 0;
    for (let li = 0; li < lines.length; li++) {
      if (/^>\s?/.test(lines[li])) {
        const content = lines[li].replace(/^>\s?/, '');
        tokens.push({ type: 'blockquote', start: lineOffset, end: lineOffset + lines[li].length, content: content });
      }
      lineOffset += lines[li].length + (li < lines.length - 1 ? 1 : 0);
    }

    // Sort tokens by start position
    tokens.sort(function(a, b) { return a.start - b.start || a.end - b.end; });

    // Step 2: Build plain text and entities
    // Remove overlapping tokens (keep first)
    const filtered = [];
    const used = new Set();
    for (const t of tokens) {
      let overlaps = false;
      for (const u of used) {
        if (t.start < u.end && t.end > u.start) { overlaps = true; break; }
      }
      if (!overlaps) {
        filtered.push(t);
        used.add(t);
      }
    }

    // Build plain text
    let lastEnd = 0;
    for (const range of filtered) {
      if (range.start > lastEnd) {
        plainText += raw.slice(lastEnd, range.start);
      }
      const contentStart = plainText.length;
      plainText += range.content;
      addEntity(range.type, contentStart, range.content.length, range.url);
      lastEnd = range.end;
    }
    if (lastEnd < raw.length) {
      plainText += raw.slice(lastEnd);
    }

    // Auto-link URLs in plain text
    const urlRe = /https?:\/\/[^\s<>"']+/g;
    let um;
    while ((um = urlRe.exec(plainText)) !== null) {
      const url = sanitizeUrl(um[0]);
      if (!url) continue;
      const start = um.index;
      const len = um[0].length;
      const overlaps = entities.some(function(e) {
        return e.type === 'text_link' && e.offset <= start && (e.offset + e.length) >= (start + len);
      });
      if (!overlaps) {
        addEntity('url', start, len, url);
      }
    }

    return { text: plainText, entities: entities };
  }

  // ===== URL sanitization =====
  function sanitizeUrl(url) {
    if (!url || typeof url !== 'string') return null;
    url = url.trim();
    if (url.length > MAX_LINK_LENGTH) return null;
    // Block dangerous schemes
    const lower = url.toLowerCase();
    if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('vbscript:')) return null;
    // Allow http, https, tg, mailto
    if (/^(https?|tg|mailto):/i.test(url)) return url;
    // Relative URLs or schemeless - prepend https
    if (!/^[a-z][a-z0-9+.-]*:/i.test(url)) {
      return 'https://' + url;
    }
    return null;
  }

  // ===== Server-side validation =====
  function validateEntities(text, entities) {
    if (typeof text !== 'string' || text.length > MAX_TEXT_LENGTH) return null;
    if (!Array.isArray(entities)) return null;
    if (entities.length > MAX_ENTITIES) return null;
    const result = [];
    for (const e of entities) {
      if (!e || typeof e !== 'object') return null;
      if (!ALLOWED_ENTITY_TYPES.has(e.type)) return null;
      if (typeof e.offset !== 'number' || !Number.isInteger(e.offset) || e.offset < 0 || e.offset >= text.length) return null;
      if (typeof e.length !== 'number' || !Number.isInteger(e.length) || e.length <= 0 || (e.offset + e.length) > text.length) return null;
      const entry = { type: e.type, offset: e.offset, length: e.length };
      if (e.type === 'text_link') {
        if (typeof e.url !== 'string') return null;
        const url = sanitizeUrl(e.url);
        if (!url) return null;
        entry.url = url;
      }
      if (e.type === 'url' && e.url) {
        const url = sanitizeUrl(e.url);
        if (!url) return null;
        entry.url = url;
      }
      result.push(entry);
    }
    return result;
  }

  // ===== Safe renderer: entities → DOM nodes =====
  function renderFormatted(text, entities, container) {
    if (!container) return;
    container.textContent = ''; // clear
    if (!text) return;

    // Sort entities by offset
    const sorted = (entities || []).slice().sort(function(a, b) {
      return a.offset - b.offset || a.length - b.length;
    });

    // Build a list of "segments" with their entity types
    // Use a simple approach: walk through text, applying entities
    let pos = 0;
    const frag = document.createDocumentFragment();

    // We need to handle overlapping entities. Use a stack approach.
    // For simplicity, process entities in order and create nested elements.
    
    // Build entity map: for each position, which entities start/end
    const starts = new Map();
    const ends = new Map();
    for (const e of sorted) {
      if (!starts.has(e.offset)) starts.set(e.offset, []);
      starts.get(e.offset).push(e);
      const endPos = e.offset + e.length;
      if (!ends.has(endPos)) ends.set(endPos, []);
      ends.get(endPos).push(e);
    }

    // Stack of active elements
    const stack = [];
    let currentParent = frag;

    function closeEntitiesAt(pos) {
      // Close entities that end at this position
      const ending = ends.get(pos);
      if (!ending) return;
      // Close in reverse order
      for (let i = stack.length - 1; i >= 0; i--) {
        const item = stack[i];
        if (ending.includes(item.entity)) {
          // Close this and all nested
          while (stack.length > i) {
            const popped = stack.pop();
            currentParent = popped.parent;
          }
          break;
        }
      }
    }

    function openEntitiesAt(pos) {
      const starting = starts.get(pos);
      if (!starting) return;
      for (const e of starting) {
        const el = createElementForEntity(e);
        currentParent.appendChild(el);
        stack.push({ entity: e, element: el, parent: currentParent });
        currentParent = el;
      }
    }

    for (let i = 0; i <= text.length; i++) {
      // Close entities ending at this position
      if (i > 0) closeEntitiesAt(i);
      // Open entities starting at this position
      openEntitiesAt(i);
      // Add text character
      if (i < text.length) {
        const char = text[i];
        const textNode = document.createTextNode(char);
        currentParent.appendChild(textNode);
      }
    }

    // Close remaining
    while (stack.length > 0) {
      stack.pop();
    }

    container.appendChild(frag);
  }

  function createElementForEntity(e) {
    let el;
    switch (e.type) {
      case 'bold':
        el = document.createElement('strong');
        break;
      case 'italic':
        el = document.createElement('em');
        break;
      case 'underline':
        el = document.createElement('u');
        break;
      case 'strikethrough':
        el = document.createElement('s');
        break;
      case 'spoiler':
        el = document.createElement('span');
        el.className = 'tg-spoiler';
        el.setAttribute('role', 'button');
        el.setAttribute('tabindex', '0');
        el.addEventListener('click', function() { el.classList.toggle('revealed'); });
        el.addEventListener('keydown', function(ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); el.classList.toggle('revealed'); } });
        break;
      case 'code':
        el = document.createElement('code');
        el.className = 'tg-code';
        break;
      case 'pre':
        el = document.createElement('pre');
        el.className = 'tg-pre';
        break;
      case 'blockquote':
        el = document.createElement('blockquote');
        el.className = 'tg-blockquote';
        break;
      case 'text_link':
        el = document.createElement('a');
        el.className = 'tg-link';
        el.href = e.url;
        el.target = '_blank';
        el.rel = 'noopener noreferrer';
        break;
      case 'url':
        el = document.createElement('a');
        el.className = 'tg-link';
        el.href = e.url || sanitizeUrl(text.slice(e.offset, e.offset + e.length));
        el.target = '_blank';
        el.rel = 'noopener noreferrer';
        break;
      default:
        el = document.createElement('span');
    }
    return el;
  }

  // ===== Floating format toolbar =====
  let _toolbar = null;
  let _toolbarRange = null;

  function createToolbar() {
    if (_toolbar) return _toolbar;
    _toolbar = document.createElement('div');
    _toolbar.id = 'fmt-toolbar';
    _toolbar.className = 'fmt-toolbar hidden';
    _toolbar.setAttribute('role', 'toolbar');
    _toolbar.setAttribute('aria-label', 'فرمت‌دهی متن');

    const buttons = [
      { label: 'B', title: 'پررنگ (Ctrl+B)', action: 'bold', style: 'font-weight:700' },
      { label: 'I', title: 'کج (Ctrl+I)', action: 'italic', style: 'font-style:italic' },
      { label: 'U', title: 'زیرخط (Ctrl+U)', action: 'underline', style: 'text-decoration:underline' },
      { label: 'S', title: 'خط‌خورده (Shift+X)', action: 'strikethrough', style: 'text-decoration:line-through' },
      { label: '||', title: 'اسپویلر', action: 'spoiler', style: '' },
      { label: '<>', title: 'کد (Ctrl+Shift+M)', action: 'code', style: 'font-family:monospace' },
      { label: '🔗', title: 'لینک (Ctrl+K)', action: 'link', style: '' },
      { label: '❝', title: 'نقل‌قول', action: 'quote', style: '' },
      { label: '✕', title: 'پاک کردن فرمت', action: 'clear', style: '' },
    ];

    for (const btn of buttons) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'fmt-btn';
      b.title = btn.title;
      b.textContent = btn.label;
      if (btn.style) b.style.cssText = btn.style;
      b.dataset.action = btn.action;
      b.addEventListener('mousedown', function(e) { e.preventDefault(); }); // keep selection
      b.addEventListener('click', function(e) {
        e.preventDefault();
        e.stopPropagation();
        applyFormat(btn.action);
      });
      _toolbar.appendChild(b);
    }

    document.body.appendChild(_toolbar);
    return _toolbar;
  }

  function showToolbar(range) {
    const tb = createToolbar();
    _toolbarRange = range;
    // Position above selection
    const rect = range.getBoundingClientRect();
    tb.style.left = (rect.left + rect.width / 2 - tb.offsetWidth / 2) + 'px';
    tb.style.top = (rect.top - tb.offsetHeight - 8) + 'px';
    tb.classList.remove('hidden');
  }

  function hideToolbar() {
    if (_toolbar) _toolbar.classList.add('hidden');
    _toolbarRange = null;
  }

  function applyFormat(action) {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    const textarea = range.startContainer;
    // Find the input element
    let input = null;
    let node = range.startContainer;
    while (node && node !== document.body) {
      if (node.nodeName === 'TEXTAREA' || node.nodeName === 'INPUT') { input = node; break; }
      node = node.parentNode;
    }
    if (!input) {
      // Try to find the message input
      input = document.querySelector('.composer input, .composer textarea, #msg-input, textarea');
    }
    if (!input) return;

    const start = input.selectionStart;
    const end = input.selectionEnd;
    if (start === end) { hideToolbar(); return; }

    const text = input.value;
    const selected = text.slice(start, end);

    let prefix = '', suffix = '';
    switch (action) {
      case 'bold': prefix = '**'; suffix = '**'; break;
      case 'italic': prefix = '__'; suffix = '__'; break;
      case 'underline': prefix = '++'; suffix = '++'; break;
      case 'strikethrough': prefix = '~~'; suffix = '~~'; break;
      case 'spoiler': prefix = '||'; suffix = '||'; break;
      case 'code': prefix = '`'; suffix = '`'; break;
      case 'link':
        const url = prompt('آدرس لینک:');
        if (!url || !sanitizeUrl(url)) { hideToolbar(); return; }
        // Insert as [text](url)
        const newText = text.slice(0, start) + '[' + selected + '](' + url + ')' + text.slice(end);
        input.value = newText;
        input.selectionStart = start;
        input.selectionEnd = start + selected.length + 2 + url.length + 2;
        input.focus();
        hideToolbar();
        return;
      case 'quote':
        // Wrap each line with >
        const lines = selected.split('\n');
        const quoted = lines.map(l => '> ' + l).join('\n');
        const newText2 = text.slice(0, start) + quoted + text.slice(end);
        input.value = newText2;
        input.selectionStart = start;
        input.selectionEnd = start + quoted.length;
        input.focus();
        hideToolbar();
        return;
      case 'clear':
        // Remove all markdown formatting from selection
        const cleaned = selected.replace(/\*\*|__|\+\+|~~|\|\||`/g, '');
        const newText3 = text.slice(0, start) + cleaned + text.slice(end);
        input.value = newText3;
        input.selectionStart = start;
        input.selectionEnd = start + cleaned.length;
        input.focus();
        hideToolbar();
        return;
      default: return;
    }

    const newText = text.slice(0, start) + prefix + selected + suffix + text.slice(end);
    input.value = newText;
    input.selectionStart = start + prefix.length;
    input.selectionEnd = start + prefix.length + selected.length;
    input.focus();
    hideToolbar();
  }

  // ===== Keyboard shortcuts =====
  if (typeof document !== 'undefined') document.addEventListener('keydown', function(e) {
    const input = document.activeElement;
    if (!input || (input.nodeName !== 'TEXTAREA' && input.nodeName !== 'INPUT')) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key === 'b') { e.preventDefault(); applyFormat('bold'); }
    else if (mod && e.key === 'i') { e.preventDefault(); applyFormat('italic'); }
    else if (mod && e.key === 'u') { e.preventDefault(); applyFormat('underline'); }
    else if (mod && e.shiftKey && (e.key === 'X' || e.key === 'x')) { e.preventDefault(); applyFormat('strikethrough'); }
    else if (mod && e.key === 'k') { e.preventDefault(); applyFormat('link'); }
    else if (mod && e.shiftKey && (e.key === 'M' || e.key === 'm')) { e.preventDefault(); applyFormat('code'); }
  });

  // ===== Show toolbar on text selection in message input =====
  if (typeof document !== 'undefined') document.addEventListener('selectionchange', function() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
      // Delay hide to allow button clicks
      setTimeout(function() {
        const activeSel = window.getSelection();
        if (!activeSel || activeSel.isCollapsed) hideToolbar();
      }, 100);
      return;
    }
    const node = sel.anchorNode;
    if (!node) return;
    let el = node.nodeType === 3 ? node.parentElement : node;
    if (!el) return;
    // Check if selection is in a message input
    const input = el.closest ? el.closest('textarea, input[type="text"]') : null;
    if (!input) return;
    // Only show if there's actual selected text
    if (sel.toString().trim().length === 0) return;
    showToolbar(sel.getRangeAt(0));
  });

  // ===== Context menu for messages =====
  // (Basic implementation - extend as needed)
  if (typeof document !== 'undefined') document.addEventListener('contextmenu', function(e) {
    const msgEl = e.target.closest ? e.target.closest('.msg, .bubble') : null;
    if (!msgEl) return;
    // Let the existing context menu handle it
    // Just ensure our toolbar doesn't interfere
  });

  // ===== Expose =====
  if (typeof window !== 'undefined') {
  window.VXTextFormat = {
    parse: parseMarkdown,
    render: renderFormatted,
    validate: validateEntities,
    sanitizeUrl: sanitizeUrl,
    showToolbar: showToolbar,
    hideToolbar: hideToolbar,
    applyFormat: applyFormat,
  };

  // ===== Auto-init =====
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function() { createToolbar(); });
    } else {
      createToolbar();
    }
  }
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { parse: parseMarkdown, render: renderFormatted, validate: validateEntities, sanitizeUrl: sanitizeUrl };
  }
})(typeof self !== 'undefined' ? self : this);
