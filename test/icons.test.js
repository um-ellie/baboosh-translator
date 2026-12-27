const test = require('node:test');
const assert = require('node:assert/strict');
const { ICON_DEFS, FLAG_DEFS } = require('../src/utils/icons.js');

test('all icon definitions have valid viewBox and SVG nodes', () => {
  const required = [
    'volume', 'volumeOff', 'copy', 'check', 'swap', 'settings',
    'info', 'close', 'retry', 'send', 'globe', 'mic', 'mail',
    'code', 'heart', 'chevronDown', 'chevronUp', 'pin', 'grip'
  ];
  for (const name of required) {
    assert.ok(ICON_DEFS[name], `Missing icon: ${name}`);
    assert.equal(typeof ICON_DEFS[name].viewBox, 'string');
    assert.ok(Array.isArray(ICON_DEFS[name].nodes) && ICON_DEFS[name].nodes.length > 0);
  }
});

test('inline SVG flags exist for both supported English accents', () => {
  assert.ok(Array.isArray(FLAG_DEFS['en-us']) && FLAG_DEFS['en-us'].length > 0);
  assert.ok(Array.isArray(FLAG_DEFS['en-gb']) && FLAG_DEFS['en-gb'].length > 0);
});

test('createIcon applies optional uniform strokeWidth override', () => {
  const { createIcon } = require('../src/utils/icons.js');
  const fakeDoc = {
    createElementNS(_ns, tag) {
      return {
        tag,
        attrs: {},
        children: [],
        setAttribute(k, v) { this.attrs[k] = v; },
        appendChild(c) { this.children.push(c); }
      };
    }
  };
  const svg = createIcon('close', fakeDoc, 'bt-icon-svg', { strokeWidth: 1.75 });
  assert.equal(svg.attrs['stroke-width'], '1.75');
  assert.equal(svg.attrs.fill, 'none');
});
