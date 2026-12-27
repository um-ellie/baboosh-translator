(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.BabooshIcons = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const ICON_DEFS = Object.freeze({
    volume: {
      viewBox: '0 0 24 24',
      nodes: [
        ['path', { d: 'M11 5 6 9H2v6h4l5 4V5Z' }],
        ['path', { d: 'M15.54 8.46a5 5 0 0 1 0 7.07' }],
        ['path', { d: 'M19.07 4.93a10 10 0 0 1 0 14.14' }]
      ]
    },
    volumeOff: {
      viewBox: '0 0 24 24',
      nodes: [
        ['path', { d: 'M11 5 6 9H2v6h4l5 4V5Z' }],
        ['path', { d: 'm22 9-6 6' }],
        ['path', { d: 'm16 9 6 6' }]
      ]
    },
    copy: {
      viewBox: '0 0 24 24',
      nodes: [
        ['rect', { width: '13', height: '13', x: '9', y: '9', rx: '2.5' }],
        ['path', { d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' }]
      ]
    },
    check: {
      viewBox: '0 0 24 24',
      strokeWidth: '2.5',
      nodes: [['path', { d: 'M20 6 9 17l-5-5' }]]
    },
    swap: {
      viewBox: '0 0 24 24',
      strokeWidth: '2.2',
      nodes: [
        ['path', { d: 'm16 3 4 4-4 4' }],
        ['path', { d: 'M20 7H4' }],
        ['path', { d: 'm8 21-4-4 4-4' }],
        ['path', { d: 'M4 17h16' }]
      ]
    },
    settings: {
      viewBox: '0 0 24 24',
      nodes: [
        ['path', { d: 'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2Z' }],
        ['circle', { cx: '12', cy: '12', r: '3' }]
      ]
    },
    info: {
      viewBox: '0 0 24 24',
      nodes: [
        ['circle', { cx: '12', cy: '12', r: '10' }],
        ['path', { d: 'M12 16v-4' }],
        ['path', { d: 'M12 8h.01' }]
      ]
    },
    close: {
      viewBox: '0 0 24 24',
      strokeWidth: '2.2',
      nodes: [
        ['path', { d: 'M18 6 6 18' }],
        ['path', { d: 'm6 6 12 12' }]
      ]
    },
    retry: {
      viewBox: '0 0 24 24',
      strokeWidth: '2.2',
      nodes: [
        ['path', { d: 'M21 12a9 9 0 1 1-2.64-6.36L21 8' }],
        ['path', { d: 'M21 3v5h-5' }]
      ]
    },
    send: {
      viewBox: '0 0 24 24',
      strokeWidth: '2.2',
      nodes: [
        ['path', { d: 'M22 2 11 13' }],
        ['path', { d: 'm22 2-7 20-4-9-9-4Z' }]
      ]
    },
    globe: {
      viewBox: '0 0 24 24',
      nodes: [
        ['circle', { cx: '12', cy: '12', r: '10' }],
        ['path', { d: 'M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20' }],
        ['path', { d: 'M2 12h20' }]
      ]
    },
    mic: {
      viewBox: '0 0 24 24',
      nodes: [
        ['path', { d: 'M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z' }],
        ['path', { d: 'M19 10v2a7 7 0 0 1-14 0v-2' }],
        ['line', { x1: '12', x2: '12', y1: '19', y2: '22' }]
      ]
    },
    mail: {
      viewBox: '0 0 24 24',
      nodes: [
        ['rect', { width: '20', height: '16', x: '2', y: '4', rx: '2' }],
        ['path', { d: 'm22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7' }]
      ]
    },
    code: {
      viewBox: '0 0 24 24',
      nodes: [
        ['path', { d: 'm18 16 4-4-4-4' }],
        ['path', { d: 'm6 8-4 4 4 4' }],
        ['path', { d: 'm14.5 4-5 16' }]
      ]
    },
    heart: {
      viewBox: '0 0 24 24',
      filled: true,
      nodes: [
        ['path', { d: 'M12 21s-7-4.5-9.5-8.5C.5 9 2.2 5 6 5c2.2 0 4 1.3 6 3.3C14 6.3 15.8 5 18 5c3.8 0 5.5 4 3.5 7.5C19 16.5 12 21 12 21Z' }]
      ]
    },
    chevronDown: {
      viewBox: '0 0 24 24',
      strokeWidth: '2.2',
      nodes: [['path', { d: 'm6 9 6 6 6-6' }]]
    },
    chevronUp: {
      viewBox: '0 0 24 24',
      strokeWidth: '2.2',
      nodes: [['path', { d: 'm18 15-6-6-6 6' }]]
    },
    pin: {
      viewBox: '0 0 24 24',
      nodes: [
        ['path', { d: 'M12 17v5' }],
        ['path', { d: 'M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z' }]
      ]
    },
    grip: {
      viewBox: '0 0 24 24',
      nodes: [
        ['path', { d: 'M5 10h14' }],
        ['path', { d: 'M5 14h14' }]
      ]
    }
  });

  const FLAG_DEFS = Object.freeze({
    'en-us': [
      ['rect', { width: '18', height: '13', fill: '#ffffff' }],
      ['rect', { width: '18', height: '1.5', y: '0', fill: '#b22234' }],
      ['rect', { width: '18', height: '1.5', y: '2.9', fill: '#b22234' }],
      ['rect', { width: '18', height: '1.5', y: '5.8', fill: '#b22234' }],
      ['rect', { width: '18', height: '1.5', y: '8.7', fill: '#b22234' }],
      ['rect', { width: '18', height: '1.5', y: '11.5', fill: '#b22234' }],
      ['rect', { width: '8', height: '7', fill: '#3c3b6e' }],
      ['circle', { cx: '2', cy: '2', r: '0.6', fill: '#ffffff' }],
      ['circle', { cx: '4.2', cy: '2', r: '0.6', fill: '#ffffff' }],
      ['circle', { cx: '6.2', cy: '2', r: '0.6', fill: '#ffffff' }],
      ['circle', { cx: '3.1', cy: '3.5', r: '0.6', fill: '#ffffff' }],
      ['circle', { cx: '5.2', cy: '3.5', r: '0.6', fill: '#ffffff' }],
      ['circle', { cx: '2', cy: '5', r: '0.6', fill: '#ffffff' }],
      ['circle', { cx: '4.2', cy: '5', r: '0.6', fill: '#ffffff' }],
      ['circle', { cx: '6.2', cy: '5', r: '0.6', fill: '#ffffff' }]
    ],
    'en-gb': [
      ['rect', { width: '18', height: '13', fill: '#012169' }],
      ['path', { d: 'M0 0 18 13M18 0 0 13', stroke: '#ffffff', 'stroke-width': '2.6' }],
      ['path', { d: 'M0 0 18 13M18 0 0 13', stroke: '#c8102e', 'stroke-width': '1.2' }],
      ['path', { d: 'M9 0v13M0 6.5h18', stroke: '#ffffff', 'stroke-width': '4' }],
      ['path', { d: 'M9 0v13M0 6.5h18', stroke: '#c8102e', 'stroke-width': '2.2' }]
    ]
  });

  function createSvgElement(doc, tag, attrs = {}) {
    const el = doc.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attrs)) {
      el.setAttribute(key, value);
    }
    return el;
  }

  function createIcon(name, doc = document, className = 'bt-icon-svg', options = {}) {
    const def = ICON_DEFS[name];
    if (!def) {
      throw new Error(`Unknown icon name: ${name}`);
    }
    const attrs = {
      class: className,
      viewBox: def.viewBox,
      'aria-hidden': 'true',
      focusable: 'false'
    };
    if (def.filled && !options.strokeOnly) {
      attrs.fill = 'currentColor';
    } else {
      attrs.fill = 'none';
      attrs.stroke = 'currentColor';
      attrs['stroke-width'] =
        options.strokeWidth !== undefined ? String(options.strokeWidth) : def.strokeWidth || '2';
      attrs['stroke-linecap'] = 'round';
      attrs['stroke-linejoin'] = 'round';
    }
    const svg = createSvgElement(doc, 'svg', attrs);
    for (const [tag, nodeAttrs] of def.nodes) {
      svg.appendChild(createSvgElement(doc, tag, nodeAttrs));
    }
    return svg;
  }

  function createFlag(accentCode, doc = document) {
    const nodes = FLAG_DEFS[accentCode];
    if (!nodes) {
      throw new Error(`Unknown flag code: ${accentCode}`);
    }
    const wrapper = doc.createElement('span');
    wrapper.className = 'bt-flag-badge';
    wrapper.setAttribute('aria-hidden', 'true');
    const svg = createSvgElement(doc, 'svg', {
      viewBox: '0 0 18 13',
      width: '20',
      height: '14'
    });
    for (const [tag, nodeAttrs] of nodes) {
      svg.appendChild(createSvgElement(doc, tag, nodeAttrs));
    }
    wrapper.appendChild(svg);
    return wrapper;
  }

  function createEqualizer(doc = document, className = 'bt-eq-bars') {
    const span = doc.createElement('span');
    span.className = className;
    span.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 3; i++) {
      span.appendChild(doc.createElement('i'));
    }
    return span;
  }

  function hydrateIcons(rootDoc = document) {
    if (!rootDoc) return;
    for (const el of rootDoc.querySelectorAll('[data-bt-icon]')) {
      const name = el.getAttribute('data-bt-icon');
      const cls = el.getAttribute('data-bt-icon-class') || 'bt-icon-svg';
      el.replaceChildren(createIcon(name, rootDoc, cls));
    }
    for (const el of rootDoc.querySelectorAll('[data-bt-flag]')) {
      const code = el.getAttribute('data-bt-flag');
      el.replaceChildren(createFlag(code, rootDoc));
    }
  }

  return {
    ICON_DEFS,
    FLAG_DEFS,
    createIcon,
    createFlag,
    createEqualizer,
    hydrateIcons
  };
});

if (
  typeof document !== 'undefined' &&
  document.currentScript &&
  document.currentScript.hasAttribute('data-icons-auto')
) {
  document.addEventListener('DOMContentLoaded', () => {
    globalThis.BabooshIcons.hydrateIcons(document);
  });
}
