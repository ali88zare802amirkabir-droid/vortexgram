// VORTEXGRAM — text formatting parser security tests.
// Run: node --test tests/text-format.test.js

const { test } = require('node:test');
const assert = require('node:assert');

const tf = require('../public/text-format.js');

test('text-format: parse strips markdown and creates entities', (t) => {
  const r = tf.parse('**bold** text');
  assert.strictEqual(r.text, 'bold text');
  assert.strictEqual(r.entities.length, 1);
  assert.strictEqual(r.entities[0].type, 'bold');
  assert.strictEqual(r.entities[0].offset, 0);
  assert.strictEqual(r.entities[0].length, 4);
});

test('text-format: parse italic', (t) => {
  const r = tf.parse('*italic*');
  assert.strictEqual(r.text, 'italic');
  assert.strictEqual(r.entities[0].type, 'italic');
});

test('text-format: parse strikethrough', (t) => {
  const r = tf.parse('~~strike~~');
  assert.strictEqual(r.text, 'strike');
  assert.strictEqual(r.entities[0].type, 'strikethrough');
});

test('text-format: parse spoiler', (t) => {
  const r = tf.parse('||spoiler||');
  assert.strictEqual(r.text, 'spoiler');
  assert.strictEqual(r.entities[0].type, 'spoiler');
});

test('text-format: parse code', (t) => {
  const r = tf.parse('`code`');
  assert.strictEqual(r.text, 'code');
  assert.strictEqual(r.entities[0].type, 'code');
});

test('text-format: parse link', (t) => {
  const r = tf.parse('[click](https://example.com)');
  assert.strictEqual(r.text, 'click');
  assert.strictEqual(r.entities[0].type, 'text_link');
  assert.strictEqual(r.entities[0].url, 'https://example.com');
});

test('text-format: sanitizeUrl blocks javascript:', (t) => {
  assert.strictEqual(tf.sanitizeUrl('javascript:alert(1)'), null);
});

test('text-format: sanitizeUrl blocks data:', (t) => {
  assert.strictEqual(tf.sanitizeUrl('data:text/html,<script>'), null);
});

test('text-format: sanitizeUrl blocks vbscript:', (t) => {
  assert.strictEqual(tf.sanitizeUrl('vbscript:msgbox(1)'), null);
});

test('text-format: validate rejects invalid type', (t) => {
  assert.strictEqual(tf.validate('hello', [{ type: 'script', offset: 0, length: 5 }]), null);
});

test('text-format: validate rejects invalid offset', (t) => {
  assert.strictEqual(tf.validate('hello', [{ type: 'bold', offset: 10, length: 2 }]), null);
});

test('text-format: validate rejects invalid length', (t) => {
  assert.strictEqual(tf.validate('hello', [{ type: 'bold', offset: 0, length: 10 }]), null);
});

test('text-format: validate rejects js url', (t) => {
  assert.strictEqual(tf.validate('hello', [{ type: 'text_link', offset: 0, length: 5, url: 'javascript:alert(1)' }]), null);
});

test('text-format: validate accepts valid entities', (t) => {
  assert.deepStrictEqual(tf.validate('hello', [{ type: 'bold', offset: 0, length: 5 }]), [{ type: 'bold', offset: 0, length: 5 }]);
});

test('text-format: XSS input treated as plain text', (t) => {
  const r = tf.parse('<script>alert(1)</script>');
  assert.strictEqual(r.text, '<script>alert(1)</script>');
  assert.strictEqual(r.entities.length, 0);
});

test('text-format: auto-link URLs', (t) => {
  const r = tf.parse('Visit https://example.com today');
  assert.ok(r.entities.some(e => e.type === 'url'));
});

test('text-format: empty input', (t) => {
  const r = tf.parse('');
  assert.strictEqual(r.text, '');
  assert.deepStrictEqual(r.entities, []);
});

test('text-format: null input', (t) => {
  const r = tf.parse(null);
  assert.strictEqual(r.text, '');
  assert.deepStrictEqual(r.entities, []);
});
