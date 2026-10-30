/* Persian-aware text normalization for search (Phase 3, 2.1) */
function normalizePersian(text) {
  if (!text) return '';
  let s = String(text);
  // Arabic -> Persian letters
  s = s.replace(/[ي]/g, 'ی').replace(/[ك]/g, 'ک').replace(/[ة]/g, 'ه');
  // Strip tashkeel / tatweel / diacritics
  s = s.replace(/[\u064B-\u0652]/g, '').replace(/[\u0670]/g, '').replace(/[\u0711]/g, '');
  // Unify spaces / ZWNJ
  s = s.replace(/[\u200C\u200D]/g, '').replace(/\s+/g, ' ').trim();
  // Persian/Arabic/Latin digits equivalence
  const persDigits = '۰۱۲۳۴۵۶۷۸۹';
  const arabDigits = '٠١٢٣٤٥٦٧٨٩';
  const latDigits = '0123456789';
  for (let i = 0; i < 10; i++) {
    s = s.replace(new RegExp(persDigits[i], 'g'), latDigits[i]);
    s = s.replace(new RegExp(arabDigits[i], 'g'), latDigits[i]);
  }
  return s.toLowerCase();
}

function highlightMatches(text, query) {
  if (!text || !query) return text || '';
  const q = normalizePersian(query);
  const words = q.split(' ').filter(w => w.length > 0);
  if (words.length === 0) return text;
  let html = String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  words.forEach(w => {
    if (w.length < 1) return;
    const re = new RegExp('(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi');
    html = html.replace(re, '<mark>$1</mark>');
  });
  return html;
}

module.exports = { normalizePersian, highlightMatches };
