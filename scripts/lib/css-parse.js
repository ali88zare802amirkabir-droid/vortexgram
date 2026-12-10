/**
 * Minimal CSS block parser: flattens at-rules and returns every declaration
 * block with its selector and absolute body offsets.
 *
 *   const { parse } = require('./lib/css-parse');
 *   const { rules } = parse(css);
 *   rules[0] → { selector, at, bodyStart, bodyEnd, body }
 *
 * CSS nesting is not used in this project; an inner block inside a rule body is
 * treated as part of that body (as the browser would for a nested at-rule).
 */
function parse(css) {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  const rules = [];
  const stack = [];
  let preludeStart = 0;
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '{') {
      const prelude = src.slice(preludeStart, i).trim();
      if (prelude.startsWith('@') && /^@(media|supports|container|layer|scope)/i.test(prelude)) {
        stack.push({ kind: 'at', prelude });
      } else {
        stack.push({ kind: 'rule', selector: prelude, bodyStart: i + 1 });
      }
      preludeStart = i + 1;
    } else if (ch === '}') {
      const frame = stack.pop();
      if (frame && frame.kind === 'rule') {
        rules.push({
          selector: frame.selector,
          at: stack.filter((f) => f.kind === 'at').map((f) => f.prelude).join(' '),
          bodyStart: frame.bodyStart,
          bodyEnd: i,
          body: src.slice(frame.bodyStart, i),
        });
      }
      preludeStart = i + 1;
    } else if (ch === ';' && stack.length === 0) {
      preludeStart = i + 1;
    }
    i += 1;
  }
  return { css: src, rules };
}

/* Iterate declarations of a rule body with absolute offsets. */
function declarations(rule, ruleBody) {
  const out = [];
  let start = 0;
  for (let i = 0; i <= ruleBody.length; i += 1) {
    if (i === ruleBody.length || ruleBody[i] === ';') {
      const chunk = ruleBody.slice(start, i);
      const colon = chunk.indexOf(':');
      /* A chunk containing braces is a nested at-rule, never a declaration:
         rewriting it would delete CSS. */
      if (colon > -1 && !/[{}]/.test(chunk) && !chunk.trim().startsWith('/*')) {
        let propEnd = 0;
        while (propEnd < chunk.length && /\s/.test(chunk[propEnd])) propEnd += 1;
        out.push({
          prop: chunk.slice(propEnd, colon).trim().toLowerCase(),
          value: chunk.slice(colon + 1).trim(),
          start: rule.bodyStart + start,
          end: rule.bodyStart + i,
          raw: chunk,
        });
      }
      start = i + 1;
    }
  }
  return out;
}

module.exports = { parse, declarations };
