'use strict';

// ── PDF.js worker ──────────────────────────────────────────────
pdfjsLib.GlobalWorkerOptions.workerSrc =
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

// ── State ──────────────────────────────────────────────────────
const state = {
  pdfDoc: null,
  rawBytes: null,
  currentPage: 1,
  totalPages: 0,
  scale: 1.5,
  // new text annotations per page: { pageNum: [{x,y,text,size,color,el}] }
  annotations: {},
  // pages deleted: Set of 1-based page numbers
  deletedPages: new Set(),
  // pending text to place on next canvas click
  pendingText: null,
  // extracted existing text per page: { pageNum: [item,...] }
  extractedTexts: {},
  // current viewport (set after each renderPage)
  currentViewport: null,
};

// ── DOM refs ───────────────────────────────────────────────────
const uploadScreen    = document.getElementById('upload-screen');
const editorScreen    = document.getElementById('editor-screen');
const fileInput       = document.getElementById('file-input');
const dropZone        = document.getElementById('drop-zone');
const canvas          = document.getElementById('pdf-canvas');
const textLayer       = document.getElementById('text-layer');
const canvasContainer = document.getElementById('canvas-container');
const thumbnailsDiv   = document.getElementById('thumbnails');
const fileNameEl      = document.getElementById('file-name');
const currentPageEl   = document.getElementById('current-page');
const totalPagesEl    = document.getElementById('total-pages');
const btnPrev         = document.getElementById('btn-prev');
const btnNext         = document.getElementById('btn-next');
const btnBack         = document.getElementById('btn-back');
const btnAddText      = document.getElementById('btn-add-text');
const btnDeletePage   = document.getElementById('btn-delete-page');
const btnDownload     = document.getElementById('btn-download');
const textModal       = document.getElementById('text-modal');
const textInput       = document.getElementById('text-input');
const fontSizeInput   = document.getElementById('font-size');
const fontColorInput  = document.getElementById('font-color');
const modalCancel     = document.getElementById('modal-cancel');
const modalConfirm    = document.getElementById('modal-confirm');
const fontBar         = document.getElementById('font-bar');
const fontList        = document.getElementById('font-list');

// ── File loading ───────────────────────────────────────────────
fileInput.addEventListener('change', e => {
  if (e.target.files[0]) loadFile(e.target.files[0]);
});

dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('dragover'); });
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
dropZone.addEventListener('drop', e => {
  e.preventDefault();
  dropZone.classList.remove('dragover');
  const file = e.dataTransfer.files[0];
  if (file && file.type === 'application/pdf') loadFile(file);
});

async function loadFile(file) {
  const reader = new FileReader();
  reader.onload = async ev => {
    state.rawBytes       = new Uint8Array(ev.target.result);
    state.annotations    = {};
    state.deletedPages   = new Set();
    state.extractedTexts = {};
    state.currentPage    = 1;

    state.pdfDoc = await pdfjsLib.getDocument({ data: state.rawBytes.slice() }).promise;
    state.totalPages = state.pdfDoc.numPages;

    fileNameEl.textContent  = file.name;
    totalPagesEl.textContent = state.totalPages;

    uploadScreen.classList.remove('active');
    editorScreen.classList.add('active');

    await buildThumbnails();
    await renderPage(state.currentPage);
  };
  reader.readAsArrayBuffer(file);
}

// ── Page rendering ─────────────────────────────────────────────
async function renderPage(num) {
  if (state.deletedPages.has(num)) {
    let n = num;
    while (state.deletedPages.has(n) && n <= state.totalPages) n++;
    if (n > state.totalPages) {
      n = num - 1;
      while (state.deletedPages.has(n) && n > 0) n--;
    }
    if (n < 1) return;
    num = n;
  }

  state.currentPage = num;
  currentPageEl.textContent = num;

  const page     = await state.pdfDoc.getPage(num);
  const viewport = page.getViewport({ scale: state.scale });
  state.currentViewport = viewport;

  canvas.width  = viewport.width;
  canvas.height = viewport.height;

  await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;

  // Render new-text annotations for this page
  renderAnnotations(num);

  // Extract + show existing text overlays
  await extractAndShowTextOverlays(num, page, viewport);

  // Update sidebar highlight
  document.querySelectorAll('.thumb-item').forEach(el => {
    el.classList.toggle('active', parseInt(el.dataset.page) === num);
  });

  btnPrev.disabled = (num <= 1) || isAllDeletedBefore(num);
  btnNext.disabled = (num >= state.totalPages) || isAllDeletedAfter(num);
}

function isAllDeletedBefore(num) {
  for (let i = num - 1; i >= 1; i--) if (!state.deletedPages.has(i)) return false;
  return true;
}
function isAllDeletedAfter(num) {
  for (let i = num + 1; i <= state.totalPages; i++) if (!state.deletedPages.has(i)) return false;
  return true;
}

// ── Thumbnails ─────────────────────────────────────────────────
async function buildThumbnails() {
  thumbnailsDiv.innerHTML = '';
  for (let i = 1; i <= state.totalPages; i++) {
    const item = document.createElement('div');
    item.className = 'thumb-item';
    item.dataset.page = i;

    const tc = document.createElement('canvas');
    item.appendChild(tc);

    const num = document.createElement('div');
    num.className = 'thumb-num';
    num.textContent = i;
    item.appendChild(num);

    item.addEventListener('click', () => {
      if (!state.deletedPages.has(i)) renderPage(i);
    });

    thumbnailsDiv.appendChild(item);

    (async () => {
      const page = await state.pdfDoc.getPage(i);
      const vp   = page.getViewport({ scale: 0.2 });
      tc.width  = vp.width;
      tc.height = vp.height;
      await page.render({ canvasContext: tc.getContext('2d'), viewport: vp }).promise;
    })();
  }
}

function markThumbDeleted(num) {
  const item = document.querySelector(`.thumb-item[data-page="${num}"]`);
  if (item) item.style.opacity = '0.3';
}

// ── Navigation ─────────────────────────────────────────────────
btnPrev.addEventListener('click', () => {
  let n = state.currentPage - 1;
  while (n >= 1 && state.deletedPages.has(n)) n--;
  if (n >= 1) renderPage(n);
});

btnNext.addEventListener('click', () => {
  let n = state.currentPage + 1;
  while (n <= state.totalPages && state.deletedPages.has(n)) n++;
  if (n <= state.totalPages) renderPage(n);
});

btnBack.addEventListener('click', () => {
  if (confirm('לחזור לדף הראשי? השינויים שלא הורדו יאבדו.')) {
    editorScreen.classList.remove('active');
    uploadScreen.classList.add('active');
    fileInput.value = '';
    fontBar.classList.add('hidden');
  }
});

// ── Delete page ────────────────────────────────────────────────
btnDeletePage.addEventListener('click', async () => {
  if (state.totalPages - state.deletedPages.size <= 1) {
    alert('לא ניתן למחוק את העמוד האחרון.');
    return;
  }
  if (!confirm(`למחוק את עמוד ${state.currentPage}?`)) return;

  state.deletedPages.add(state.currentPage);
  markThumbDeleted(state.currentPage);

  let n = state.currentPage + 1;
  while (n <= state.totalPages && state.deletedPages.has(n)) n++;
  if (n > state.totalPages) {
    n = state.currentPage - 1;
    while (n >= 1 && state.deletedPages.has(n)) n--;
  }
  await renderPage(n);
});

// ── NEW text annotations (add text tool) ──────────────────────
btnAddText.addEventListener('click', () => {
  textInput.value = '';
  textModal.classList.remove('hidden');
  textInput.focus();
});

modalCancel.addEventListener('click', () => {
  textModal.classList.add('hidden');
  state.pendingText = null;
  canvasContainer.classList.remove('placing');
});

modalConfirm.addEventListener('click', () => {
  const txt = textInput.value.trim();
  if (!txt) return;
  state.pendingText = {
    text:  txt,
    size:  parseInt(fontSizeInput.value) || 16,
    color: fontColorInput.value,
  };
  textModal.classList.add('hidden');
  canvasContainer.classList.add('placing');
  canvasContainer.title = 'לחץ על המיקום הרצוי בעמוד';
});

// Place new text on canvas click
canvasContainer.addEventListener('click', e => {
  if (!state.pendingText) return;
  if (e.target.classList.contains('delete-btn')) return;

  const rect = canvasContainer.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;

  const ann = { ...state.pendingText, x, y };
  if (!state.annotations[state.currentPage]) state.annotations[state.currentPage] = [];
  state.annotations[state.currentPage].push(ann);

  placeTextOverlay(ann, state.annotations[state.currentPage].length - 1, state.currentPage);

  state.pendingText = null;
  canvasContainer.classList.remove('placing');
  canvasContainer.title = '';
});

function renderAnnotations(pageNum) {
  // Remove only NEW text overlays (not extracted)
  document.querySelectorAll('.text-overlay').forEach(el => el.remove());
  (state.annotations[pageNum] || []).forEach((ann, idx) => {
    placeTextOverlay(ann, idx, pageNum);
  });
}

function placeTextOverlay(ann, idx, pageNum) {
  const el = document.createElement('div');
  el.className = 'text-overlay';
  el.style.left      = ann.x + 'px';
  el.style.top       = ann.y + 'px';
  el.style.fontSize  = ann.size + 'px';
  el.style.color     = ann.color;
  el.textContent     = ann.text;

  const del = document.createElement('span');
  del.className   = 'delete-btn';
  del.textContent = '×';
  del.addEventListener('click', e => {
    e.stopPropagation();
    state.annotations[pageNum].splice(idx, 1);
    el.remove();
  });
  el.appendChild(del);

  makeDraggable(el, ann);
  textLayer.appendChild(el);
  ann.el = el;
}

function makeDraggable(el, ann) {
  let startX, startY, origX, origY;
  el.addEventListener('mousedown', e => {
    if (e.target.classList.contains('delete-btn')) return;
    e.preventDefault();
    startX = e.clientX; startY = e.clientY;
    origX = ann.x; origY = ann.y;

    function onMove(e) {
      ann.x = origX + (e.clientX - startX);
      ann.y = origY + (e.clientY - startY);
      el.style.left = ann.x + 'px';
      el.style.top  = ann.y + 'px';
    }
    function onUp() {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    }
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  });
}

// ── Extracted text overlays ────────────────────────────────────
async function extractAndShowTextOverlays(pageNum, page, viewport) {
  // Remove old extracted overlays
  document.querySelectorAll('.extracted-overlay').forEach(el => el.remove());

  // Extract text content (only once per page per session)
  if (!state.extractedTexts[pageNum]) {
    const content = await page.getTextContent();
    const styles  = content.styles || {};

    state.extractedTexts[pageNum] = content.items
      .filter(item => item.str && item.str.trim().length > 0)
      .map(item => {
        const fontSizePDF = Math.max(Math.abs(item.transform[0]), Math.abs(item.transform[3])) || 12;
        // pdf.js resolves the actual CSS font family for each font
        const fontStyle    = styles[item.fontName] || {};
        const cssFontFamily = fontStyle.fontFamily || getCSSFont(item.fontName);
        return {
          str:               item.str,
          originalStr:       item.str,
          transform:         [...item.transform],
          originalTransform: [...item.transform],
          fontName:          item.fontName || '',
          cssFontFamily,
          width:             item.width   || 0,
          fontSizePDF,
          color:             null,   // sampled from canvas below
          deleted:           false,
        };
      });
  }

  // Sample text colours from the freshly rendered canvas
  samplePageColors(state.extractedTexts[pageNum], viewport);

  renderExtractedOverlays(pageNum, viewport);
  updateFontPanel(pageNum);
}

// Sample the rendered-canvas colour at each text item's centre.
// Text is usually the darkest pixel in a small region around that point.
function samplePageColors(items, viewport) {
  const ctx = canvas.getContext('2d');
  for (const item of items) {
    if (item.color) continue;   // already sampled
    try {
      const tx = item.originalTransform[4];
      const ty = item.originalTransform[5];
      // Sample near the middle of the text
      const [cx, cy] = viewport.convertToViewportPoint(
        tx + (item.width || 0) * 0.4,
        ty + item.fontSizePDF * 0.5
      );
      // Grab a small patch and find the darkest pixel (= text colour)
      const patchW = Math.max(1, Math.min(Math.round(Math.abs(item.width) * viewport.transform[0] * 0.6), 20));
      const patchH = Math.max(1, Math.min(Math.round(item.fontSizePDF * viewport.transform[0] * 0.6), 20));
      const x0 = Math.max(0, Math.round(cx - patchW / 2));
      const y0 = Math.max(0, Math.round(cy - patchH / 2));
      const data = ctx.getImageData(x0, y0, patchW, patchH).data;

      let minBrightness = 255, bestR = 0, bestG = 0, bestB = 0;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i+1], b = data[i+2], a = data[i+3];
        if (a < 128) continue;
        const brightness = (r + g + b) / 3;
        if (brightness < minBrightness) {
          minBrightness = brightness;
          bestR = r; bestG = g; bestB = b;
        }
      }
      // If everything is near-white, default to black
      item.color = minBrightness > 200
        ? '#000000'
        : '#' + [bestR, bestG, bestB].map(v => v.toString(16).padStart(2,'0')).join('');
    } catch (_) {
      item.color = '#000000';
    }
  }
}

function renderExtractedOverlays(pageNum, viewport) {
  document.querySelectorAll('.extracted-overlay').forEach(el => el.remove());

  (state.extractedTexts[pageNum] || []).forEach((item, idx) => {
    if (item.deleted) return;
    const el = createExtractedOverlay(item, idx, pageNum, viewport);
    if (el) textLayer.appendChild(el);
  });
}

function createExtractedOverlay(item, idx, pageNum, viewport) {
  const tx = item.transform[4];
  const ty = item.transform[5];
  const fontSizePDF = item.fontSizePDF;

  // Baseline point in canvas coords
  const [cx, cy] = viewport.convertToViewportPoint(tx, ty);

  // End of text (width along x)
  const [ex]     = viewport.convertToViewportPoint(tx + (item.width || 0), ty);

  // Top of text (font height above baseline)
  const [, topY] = viewport.convertToViewportPoint(tx, ty + fontSizePDF);

  const canvasW = Math.abs(ex - cx);
  const canvasH = Math.abs(topY - cy);

  if (canvasH < 2) return null;  // skip invisible items

  const left = Math.min(cx, ex);
  const top  = cy - canvasH;     // cy = baseline; go up by font height

  const el = document.createElement('div');
  el.className   = 'extracted-overlay';
  el.dataset.idx = idx;
  el.dataset.page = pageNum;

  el.style.left       = left + 'px';
  el.style.top        = top + 'px';
  el.style.width      = Math.max(canvasW, 10) + 'px';
  el.style.height     = Math.max(canvasH, 8) + 'px';
  el.style.fontSize   = canvasH + 'px';
  el.style.fontFamily = item.cssFontFamily || getCSSFont(item.fontName);
  el.style.direction  = isHebrew(item.str) ? 'rtl' : 'ltr';

  // Text span (becomes editable on click)
  const textSpan = document.createElement('span');
  textSpan.className   = 'ext-text-span';
  textSpan.textContent = item.str;
  textSpan.style.color = item.color || '#000';   // real original colour
  el.appendChild(textSpan);

  // If already edited in this session, show visually
  if (item.str !== item.originalStr) applyEditedStyle(el, textSpan, item);

  // Font name tooltip
  const badge = document.createElement('div');
  badge.className   = 'font-badge';
  badge.textContent = getReadableFontName(item.fontName);
  el.appendChild(badge);

  // Delete button
  const del = document.createElement('span');
  del.className   = 'delete-btn';
  del.textContent = '×';
  del.addEventListener('click', e => {
    e.stopPropagation();
    item.deleted = true;
    el.remove();
  });
  el.appendChild(del);

  // Click → inline edit
  el.addEventListener('click', e => {
    if (e.target.classList.contains('delete-btn')) return;
    if (state.pendingText) return;
    if (!el.classList.contains('editing')) enterEditMode(el, textSpan, item);
  });

  // Drag to reposition (when not editing)
  makeExtractedDraggable(el, item, viewport);

  return el;
}

function applyEditedStyle(el, textSpan, item) {
  el.style.background   = 'white';
  el.style.outline      = '1.5px dashed #1a73e8';
  el.style.borderRadius = '2px';
  el.style.zIndex       = '5';
  textSpan.style.opacity    = '1';          // override the default opacity:0
  textSpan.style.color      = (item && item.color) ? item.color : '#000';
  textSpan.style.fontFamily = el.style.fontFamily;  // inherit the matched font
  textSpan.style.fontSize   = el.style.fontSize;
  textSpan.style.background = 'transparent';
}

function enterEditMode(el, textSpan, item) {
  el.classList.add('editing');
  textSpan.contentEditable = 'true';
  el.style.width    = 'auto';
  el.style.minWidth = el.offsetWidth + 'px';

  textSpan.focus();

  // Select all existing text
  const range = document.createRange();
  range.selectNodeContents(textSpan);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);

  // Use AbortController so keydown listener is cleaned up after commit
  const ac = new AbortController();

  function commit() {
    ac.abort();
    const newStr = textSpan.textContent;
    item.str = newStr;
    textSpan.contentEditable = 'false';
    el.classList.remove('editing');
    el.style.width    = '';
    el.style.minWidth = '';
    // Keep text visible so user can see the change (covers original PDF text)
    applyEditedStyle(el, textSpan, item);
  }

  textSpan.addEventListener('blur', commit, { once: true });

  textSpan.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      textSpan.blur();
    }
    if (e.key === 'Escape') {
      textSpan.textContent = item.str; // revert
      textSpan.blur();
    }
  }, { signal: ac.signal });
}

function makeExtractedDraggable(el, item, viewport) {
  let startX, startY, startLeft, startTop;

  el.addEventListener('mousedown', e => {
    if (e.target.classList.contains('delete-btn')) return;
    if (el.classList.contains('editing')) return;
    if (e.target.contentEditable === 'true') return;

    e.preventDefault();
    startX    = e.clientX;
    startY    = e.clientY;
    startLeft = parseFloat(el.style.left);
    startTop  = parseFloat(el.style.top);

    function onMove(e) {
      el.style.left = (startLeft + e.clientX - startX) + 'px';
      el.style.top  = (startTop  + e.clientY - startY) + 'px';
    }

    function onUp(e) {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);

      const newLeft = startLeft + e.clientX - startX;
      const newTop  = startTop  + e.clientY - startY;

      // Baseline canvas position = bottom-left of overlay
      const baselineCX = newLeft;
      const baselineCY = newTop + parseFloat(el.style.height);

      // Convert canvas → PDF space
      const [newPdfX, newPdfY] = canvasToPdf(viewport, baselineCX, baselineCY);
      item.transform[4] = newPdfX;
      item.transform[5] = newPdfY;
    }

    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  });
}

// Convert a canvas point back to PDF user-space point.
// Works for standard (non-rotated) pages.
function canvasToPdf(viewport, cx, cy) {
  const [a, , , d, e, f] = viewport.transform;
  return [(cx - e) / a, (cy - f) / d];
}

// ── Font utilities ─────────────────────────────────────────────
function getReadableFontName(fontName) {
  if (!fontName) return 'לא ידוע';
  // Strip 6-char subset prefix like "ABCDEF+"
  let name = fontName.replace(/^[A-Z]{6}\+/, '');
  name = name.replace(/[-_]/g, ' ').replace(/\bMT\b/g, '').replace(/\bPS\b/g, '').trim();
  return name || fontName;
}

function getCSSFont(fontName) {
  const lower = (fontName || '').toLowerCase();
  if (lower.includes('times') || lower.includes('roman')) return '"Times New Roman", Times, serif';
  if (lower.includes('courier') || lower.includes('mono'))  return '"Courier New", Courier, monospace';
  if (lower.includes('symbol')) return 'Symbol, serif';
  return 'Arial, Helvetica, sans-serif';
}

function isHebrew(str) {
  return /[\u0590-\u05FF\uFB1D-\uFB4F]/.test(str);
}

// Map a text item's CSS font family to the closest pdf-lib standard font
async function getPdfLibFontForItem(doc, item) {
  const f = (item.cssFontFamily || item.fontName || '').toLowerCase();
  const bold    = f.includes('bold');
  const italic  = f.includes('italic') || f.includes('oblique');
  if (f.includes('times') || f.includes('roman')) {
    if (bold && italic) return doc.embedFont(PDFLib.StandardFonts.TimesRomanBoldItalic);
    if (bold)           return doc.embedFont(PDFLib.StandardFonts.TimesRomanBold);
    if (italic)         return doc.embedFont(PDFLib.StandardFonts.TimesRomanItalic);
    return doc.embedFont(PDFLib.StandardFonts.TimesRoman);
  }
  if (f.includes('courier') || f.includes('mono')) {
    if (bold)   return doc.embedFont(PDFLib.StandardFonts.CourierBold);
    if (italic) return doc.embedFont(PDFLib.StandardFonts.CourierOblique);
    return doc.embedFont(PDFLib.StandardFonts.Courier);
  }
  if (bold && italic) return doc.embedFont(PDFLib.StandardFonts.HelveticaBoldOblique);
  if (bold)           return doc.embedFont(PDFLib.StandardFonts.HelveticaBold);
  if (italic)         return doc.embedFont(PDFLib.StandardFonts.HelveticaOblique);
  return doc.embedFont(PDFLib.StandardFonts.Helvetica);
}

function hexToRgbPdf(hex) {
  const h = (hex || '#000000').replace('#', '');
  return PDFLib.rgb(
    parseInt(h.slice(0,2), 16) / 255,
    parseInt(h.slice(2,4), 16) / 255,
    parseInt(h.slice(4,6), 16) / 255
  );
}

function updateFontPanel(pageNum) {
  const items = state.extractedTexts[pageNum] || [];
  const fonts = [...new Set(items.map(i => getReadableFontName(i.fontName)))].filter(Boolean);

  if (fonts.length === 0) {
    fontBar.classList.add('hidden');
    return;
  }

  fontBar.classList.remove('hidden');
  fontList.innerHTML = '';
  fonts.forEach(f => {
    const chip = document.createElement('span');
    chip.className   = 'font-chip';
    chip.textContent = f;
    fontList.appendChild(chip);
  });
}

// ── Download (export PDF) ──────────────────────────────────────
btnDownload.addEventListener('click', async () => {
  btnDownload.textContent = 'מכין...';
  btnDownload.disabled    = true;

  try {
    const pdfLibDoc = await PDFLib.PDFDocument.load(state.rawBytes.slice());
    const pages     = pdfLibDoc.getPages();

    // Embed Helvetica for new/edited text
    const helvetica = await pdfLibDoc.embedFont(PDFLib.StandardFonts.Helvetica);

    // ── Apply extracted-text edits ──────────────────────────────
    for (const [pageNumStr, items] of Object.entries(state.extractedTexts)) {
      const pageNum = parseInt(pageNumStr);
      if (state.deletedPages.has(pageNum)) continue;

      const page           = pages[pageNum - 1];
      const { height: pH } = page.getSize();

      for (const item of items) {
        const wasEdited = item.str !== item.originalStr;
        const wasMoved  =
          item.transform[4] !== item.originalTransform[4] ||
          item.transform[5] !== item.originalTransform[5];

        if (!item.deleted && !wasEdited && !wasMoved) continue;

        // White-out original position
        const origX = item.originalTransform[4];
        const origY = item.originalTransform[5];
        const pad   = item.fontSizePDF * 0.15;

        page.drawRectangle({
          x:      origX - pad,
          y:      origY - pad,
          width:  Math.abs(item.width) + pad * 2,
          height: item.fontSizePDF + pad * 2,
          color:  PDFLib.rgb(1, 1, 1),
          opacity: 1,
        });

        // Draw new text (unless deleted)
        if (!item.deleted && item.str.trim().length > 0) {
          try {
            // Use the sampled original colour
            const itemFont  = await getPdfLibFontForItem(pdfLibDoc, item);
            const itemColor = hexToRgbPdf(item.color || '#000000');
            page.drawText(item.str, {
              x:    item.transform[4],
              y:    item.transform[5],
              size: item.fontSizePDF,
              font: itemFont,
              color: itemColor,
            });
          } catch (_) {
            // drawText can fail for non-Latin chars with standard fonts; silently skip
          }
        }
      }
    }

    // ── Apply NEW text annotations ──────────────────────────────
    for (const [pageNumStr, anns] of Object.entries(state.annotations)) {
      const pageNum = parseInt(pageNumStr);
      if (state.deletedPages.has(pageNum)) continue;

      const page = pages[pageNum - 1];
      const { width: pdfW, height: pdfH } = page.getSize();

      const pdfJsPage = await state.pdfDoc.getPage(pageNum);
      const vp = pdfJsPage.getViewport({ scale: state.scale });
      const scaleX = pdfW / vp.width;
      const scaleY = pdfH / vp.height;

      for (const ann of anns) {
        const pdfX = ann.x * scaleX;
        const pdfY = pdfH - (ann.y * scaleY) - (ann.size * scaleY);

        const r = parseInt(ann.color.slice(1,3), 16) / 255;
        const g = parseInt(ann.color.slice(3,5), 16) / 255;
        const b = parseInt(ann.color.slice(5,7), 16) / 255;

        try {
          page.drawText(ann.text, {
            x: pdfX, y: pdfY,
            size: ann.size,
            font: helvetica,
            color: PDFLib.rgb(r, g, b),
          });
        } catch (_) {}
      }
    }

    // ── Remove deleted pages (reverse order) ───────────────────
    const toDelete = [...state.deletedPages].sort((a, b) => b - a);
    for (const num of toDelete) pdfLibDoc.removePage(num - 1);

    // ── Save & download ────────────────────────────────────────
    const pdfBytes = await pdfLibDoc.save();
    const blob     = new Blob([pdfBytes], { type: 'application/pdf' });
    const url      = URL.createObjectURL(blob);
    const a        = document.createElement('a');
    a.href         = url;
    a.download     = (fileNameEl.textContent.replace(/\.pdf$/i, '') || 'edited') + '_edited.pdf';
    a.click();
    URL.revokeObjectURL(url);

  } catch (err) {
    console.error(err);
    alert('שגיאה בייצוא: ' + err.message);
  } finally {
    btnDownload.textContent = 'הורד PDF';
    btnDownload.disabled    = false;
  }
});
