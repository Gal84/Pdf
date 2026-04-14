'use strict';

// ── PDF.js worker ──────────────────────────────────────────────
pdfjsLib.GlobalWorkerOptions.workerSrc =
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

// ── State ──────────────────────────────────────────────────────
const state = {
  pdfDoc: null,       // pdf.js document (for rendering)
  pdfLibDoc: null,    // pdf-lib document (for export)
  rawBytes: null,     // original file bytes
  currentPage: 1,
  totalPages: 0,
  scale: 1.5,
  // text annotations per page: { pageNum: [{x, y, text, size, color, el}] }
  annotations: {},
  // pages deleted: Set of 1-based page numbers
  deletedPages: new Set(),
  // pending text to place on next canvas click
  pendingText: null,
};

// ── DOM refs ───────────────────────────────────────────────────
const uploadScreen  = document.getElementById('upload-screen');
const editorScreen  = document.getElementById('editor-screen');
const fileInput     = document.getElementById('file-input');
const dropZone      = document.getElementById('drop-zone');
const canvas        = document.getElementById('pdf-canvas');
const textLayer     = document.getElementById('text-layer');
const canvasContainer = document.getElementById('canvas-container');
const thumbnailsDiv = document.getElementById('thumbnails');
const fileNameEl    = document.getElementById('file-name');
const currentPageEl = document.getElementById('current-page');
const totalPagesEl  = document.getElementById('total-pages');
const btnPrev       = document.getElementById('btn-prev');
const btnNext       = document.getElementById('btn-next');
const btnBack       = document.getElementById('btn-back');
const btnAddText    = document.getElementById('btn-add-text');
const btnDeletePage = document.getElementById('btn-delete-page');
const btnDownload   = document.getElementById('btn-download');
const textModal     = document.getElementById('text-modal');
const textInput     = document.getElementById('text-input');
const fontSizeInput = document.getElementById('font-size');
const fontColorInput= document.getElementById('font-color');
const modalCancel   = document.getElementById('modal-cancel');
const modalConfirm  = document.getElementById('modal-confirm');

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
    state.rawBytes = new Uint8Array(ev.target.result);
    state.annotations = {};
    state.deletedPages = new Set();
    state.currentPage = 1;

    // Load with pdf.js for rendering
    state.pdfDoc = await pdfjsLib.getDocument({ data: state.rawBytes.slice() }).promise;
    state.totalPages = state.pdfDoc.numPages;

    fileNameEl.textContent = file.name;
    totalPagesEl.textContent = state.totalPages;

    // Show editor
    uploadScreen.classList.remove('active');
    editorScreen.classList.add('active');

    await buildThumbnails();
    await renderPage(state.currentPage);
  };
  reader.readAsArrayBuffer(file);
}

// ── Rendering ─────────────────────────────────────────────────
async function renderPage(num) {
  if (state.deletedPages.has(num)) {
    // find next valid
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

  const page = await state.pdfDoc.getPage(num);
  const viewport = page.getViewport({ scale: state.scale });

  canvas.width  = viewport.width;
  canvas.height = viewport.height;

  await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;

  // Render text annotations for this page
  renderAnnotations(num);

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

    // Render thumbnail async
    (async () => {
      const page = await state.pdfDoc.getPage(i);
      const vp = page.getViewport({ scale: 0.2 });
      tc.width = vp.width;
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

  // Navigate away
  let n = state.currentPage + 1;
  while (n <= state.totalPages && state.deletedPages.has(n)) n++;
  if (n > state.totalPages) {
    n = state.currentPage - 1;
    while (n >= 1 && state.deletedPages.has(n)) n--;
  }
  await renderPage(n);
});

// ── Text annotations ───────────────────────────────────────────
btnAddText.addEventListener('click', () => {
  textInput.value = '';
  textModal.classList.remove('hidden');
  textInput.focus();
});

modalCancel.addEventListener('click', () => {
  textModal.classList.add('hidden');
  state.pendingText = null;
});

modalConfirm.addEventListener('click', () => {
  const txt = textInput.value.trim();
  if (!txt) return;
  state.pendingText = {
    text: txt,
    size: parseInt(fontSizeInput.value) || 16,
    color: fontColorInput.value,
  };
  textModal.classList.add('hidden');
  canvasContainer.style.cursor = 'crosshair';
  canvasContainer.title = 'לחץ על המיקום הרצוי בעמוד';
});

// Place text on canvas click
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
  canvasContainer.style.cursor = '';
  canvasContainer.title = '';
});

function renderAnnotations(pageNum) {
  textLayer.innerHTML = '';
  (state.annotations[pageNum] || []).forEach((ann, idx) => {
    placeTextOverlay(ann, idx, pageNum);
  });
}

function placeTextOverlay(ann, idx, pageNum) {
  const el = document.createElement('div');
  el.className = 'text-overlay';
  el.style.left   = ann.x + 'px';
  el.style.top    = ann.y + 'px';
  el.style.fontSize = ann.size + 'px';
  el.style.color  = ann.color;
  el.textContent  = ann.text;

  // Delete button
  const del = document.createElement('span');
  del.className = 'delete-btn';
  del.textContent = '×';
  del.addEventListener('click', e => {
    e.stopPropagation();
    state.annotations[pageNum].splice(idx, 1);
    el.remove();
  });
  el.appendChild(del);

  // Drag to reposition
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

// ── Download (export PDF) ──────────────────────────────────────
btnDownload.addEventListener('click', async () => {
  btnDownload.textContent = 'מכין...';
  btnDownload.disabled = true;

  try {
    // Load with pdf-lib
    const pdfLibDoc = await PDFLib.PDFDocument.load(state.rawBytes.slice());
    const pages = pdfLibDoc.getPages();

    // Embed a font that supports Latin + numbers (Helvetica built-in)
    const helvetica = await pdfLibDoc.embedFont(PDFLib.StandardFonts.Helvetica);

    // Apply text annotations (scale from canvas coords to PDF coords)
    for (const [pageNumStr, anns] of Object.entries(state.annotations)) {
      const pageNum = parseInt(pageNumStr);
      if (state.deletedPages.has(pageNum)) continue;

      const page = pages[pageNum - 1];
      const { width: pdfW, height: pdfH } = page.getSize();

      // Canvas dimensions at state.scale
      const pdfJsPage = await state.pdfDoc.getPage(pageNum);
      const vp = pdfJsPage.getViewport({ scale: state.scale });
      const scaleX = pdfW / vp.width;
      const scaleY = pdfH / vp.height;

      for (const ann of anns) {
        const pdfX = ann.x * scaleX;
        // PDF y=0 is bottom; canvas y=0 is top
        const pdfY = pdfH - (ann.y * scaleY) - (ann.size * scaleY);

        // Parse hex color
        const r = parseInt(ann.color.slice(1,3), 16) / 255;
        const g = parseInt(ann.color.slice(3,5), 16) / 255;
        const b = parseInt(ann.color.slice(5,7), 16) / 255;

        page.drawText(ann.text, {
          x: pdfX,
          y: pdfY,
          size: ann.size,
          font: helvetica,
          color: PDFLib.rgb(r, g, b),
        });
      }
    }

    // Remove deleted pages (reverse order to keep indices correct)
    const toDelete = [...state.deletedPages].sort((a, b) => b - a);
    for (const num of toDelete) {
      pdfLibDoc.removePage(num - 1);
    }

    const pdfBytes = await pdfLibDoc.save();
    const blob = new Blob([pdfBytes], { type: 'application/pdf' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = (fileNameEl.textContent.replace(/\.pdf$/i, '') || 'edited') + '_edited.pdf';
    a.click();
    URL.revokeObjectURL(url);
  } catch (err) {
    console.error(err);
    alert('שגיאה בייצוא: ' + err.message);
  } finally {
    btnDownload.textContent = 'הורד PDF';
    btnDownload.disabled = false;
  }
});
