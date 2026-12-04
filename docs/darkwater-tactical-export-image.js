import { Vector2 } from 'three';

// Tiles keep the WebGL drawing buffer small on phones while preserving native
// geometry detail across the full 4096-pixel image.
function renderTiles(context, renderer, scene, camera, width, height) {
  const size = renderer.getSize(new Vector2());
  const ratio = renderer.getPixelRatio();
  const tileCamera = camera.clone();
  const tileWidth = Math.min(width, 1024), tileHeight = Math.min(height, 1024);
  try {
    renderer.setDrawingBufferSize(tileWidth, tileHeight, 1);
    for (let y = 0; y < height; y += tileHeight) {
      for (let x = 0; x < width; x += tileWidth) {
        tileCamera.setViewOffset(width, height, x, y, tileWidth, tileHeight);
        renderer.render(scene, tileCamera);
        context.drawImage(renderer.domElement, x, y);
      }
    }
  } finally {
    renderer.setDrawingBufferSize(size.x, size.y, ratio);
  }
}

function drawBadge(context, box, style) {
  const line = parseFloat(style.borderTopWidth) || 0;
  context.beginPath();
  context.roundRect(box.x + line / 2, box.y + line / 2, box.width - line, box.height - line, parseFloat(style.borderTopLeftRadius) || 0);
  context.fillStyle = style.backgroundColor;
  context.fill();
  if (line) {
    context.lineWidth = line;
    context.strokeStyle = style.borderTopColor;
    context.stroke();
  }
}

function setFont(context, style) {
  context.font = [style.fontStyle, style.fontWeight, style.fontSize, style.fontFamily].join(' ');
  context.fillStyle = style.color;
  context.textBaseline = 'middle';
}

// Draw the same retail sprite or vector glyph that is visible on each pin.
function drawPin(context, node, box) {
  const style = getComputedStyle(node);
  drawBadge(context, box, style);
  if (node.getAttribute('aria-pressed') === 'true') {
    context.lineWidth = 2;
    context.strokeStyle = '#fbf38f';
    context.stroke();
  }
  const sprite = node.querySelector('img.map-native-symbol');
  if (sprite) {
    const icon = sprite.getBoundingClientRect();
    window.DUKEMapSymbols.drawNative(context, sprite.getAttribute('src'),
      box.x + (box.width - icon.width) / 2, box.y + (box.height - icon.height) / 2, icon.width, icon.height);
    return;
  }
  const svg = node.querySelector('svg');
  if (!svg) return;
  const view = svg.viewBox.baseVal, icon = svg.getBoundingClientRect();
  context.save();
  context.translate(box.x + (box.width - icon.width) / 2, box.y + (box.height - icon.height) / 2);
  context.scale(icon.width / view.width, icon.height / view.height);
  context.translate(-view.x, -view.y);
  for (const shape of svg.children) {
    const paint = getComputedStyle(shape);
    const path = new Path2D(shape.getAttribute('d') || '');
    if (shape.localName === 'circle') path.arc(shape.cx.baseVal.value, shape.cy.baseVal.value, shape.r.baseVal.value, 0, 2 * Math.PI);
    context.lineWidth = parseFloat(paint.strokeWidth);
    context.lineCap = paint.strokeLinecap;
    context.lineJoin = paint.strokeLinejoin;
    context.globalAlpha = Number(paint.opacity);
    context.setLineDash(paint.strokeDasharray === 'none' ? [] : paint.strokeDasharray.split(/[, ]+/).map(parseFloat));
    if (paint.fill !== 'none') {
      context.fillStyle = paint.fill;
      context.fill(path);
    }
    if (paint.stroke !== 'none') {
      context.strokeStyle = paint.stroke;
      context.stroke(path);
    }
  }
  context.restore();
}

function drawPersonalPin(context, node, box) {
  const style = getComputedStyle(node);
  drawBadge(context, box, style);
  const left = box.x + parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth);
  const mid = box.y + box.height / 2;
  context.fillStyle = style.getPropertyValue('--pin-color').trim() || style.borderLeftColor;
  context.beginPath();
  context.arc(left + 3.5, mid, 3.5, 0, 2 * Math.PI);
  context.fill();
  setFont(context, style);
  context.textAlign = 'left';
  // The on-map badge can ellipsize long custom names, including emoji.
  const available = box.width - 2 * (left - box.x) - 12;
  let label = node.textContent;
  if (context.measureText(label).width > available) {
    const glyphs = Array.from(label);
    while (glyphs.length && context.measureText(glyphs.join('') + '…').width > available) glyphs.pop();
    label = glyphs.join('') + '…';
  }
  context.fillText(label, left + 12, mid);
}

function drawOverlays(context, stage, viewport) {
  function boxOf(element) {
    const box = element.getBoundingClientRect();
    return {x: box.left - viewport.left, y: box.top - viewport.top, width: box.width, height: box.height};
  }
  for (const node of stage.querySelectorAll('.tactical-poi:not([hidden])')) drawPin(context, node, boxOf(node));
  for (const node of stage.querySelectorAll('#tactical-labels:not([hidden]) > *')) {
    const style = getComputedStyle(node);
    if (style.visibility !== 'visible') continue;
    const box = boxOf(node), label = node.querySelector('span');
    const textBox = boxOf(label);
    if (node.classList.contains('floor-label')) drawBadge(context, box, style);
    setFont(context, style);
    context.textAlign = 'center';
    const x = textBox.x + textBox.width / 2, y = textBox.y + textBox.height / 2;
    const stroke = parseFloat(style.webkitTextStrokeWidth);
    if (stroke) {
      context.lineWidth = stroke;
      context.lineJoin = 'round';
      context.strokeStyle = style.webkitTextStrokeColor;
      context.strokeText(label.textContent, x, y);
    }
    context.fillText(label.textContent, x, y);
    const img = node.querySelector('img');
    if (img?.naturalWidth) {
      const icon = boxOf(img);
      context.drawImage(img, icon.x, icon.y, icon.width, icon.height);
    }
  }
  const sketch = stage.querySelector('.tactical-note-canvas');
  if (sketch?.width && sketch.height) context.drawImage(sketch, 0, 0, viewport.width, viewport.height);
  for (const pin of stage.querySelectorAll('.personal-map-pin:not([hidden])')) drawPersonalPin(context, pin, boxOf(pin));
}

export async function exportTacticalImage({stage, renderer, scene, camera, withFullMapFrame, floorLabel, language}) {
  const canvas = document.createElement('canvas');
  try {
    await window.DUKEMapSymbols.ready;
    withFullMapFrame(() => {
      const viewport = renderer.domElement.getBoundingClientRect();
      if (!viewport.width || !viewport.height) throw Error('Map is not visible');
      const scale = 4096 / Math.max(viewport.width, viewport.height);
      canvas.width = Math.max(1, Math.round(viewport.width * scale));
      canvas.height = Math.max(1, Math.round(viewport.height * scale));
      const context = canvas.getContext('2d', {alpha: false});
      if (!context) throw Error('Map export canvas is unavailable');
      renderTiles(context, renderer, scene, camera, canvas.width, canvas.height);
      context.scale(canvas.width / viewport.width, canvas.height / viewport.height);
      drawOverlays(context, stage, viewport);
    });
    const blob = await new Promise((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(Error('PNG encoding failed')), 'image/png'));
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = ['DUKE', language === 'en' ? 'Darkwater' : '黑水基地', floorLabel, canvas.width + 'x' + canvas.height].join('-') + '.png';
    document.body.append(a);
    try { a.click(); }
    finally { a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); }
  } finally {
    canvas.width = canvas.height = 1;
  }
}
