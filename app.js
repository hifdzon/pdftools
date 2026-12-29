const fileInput = document.getElementById("fileInput");
const pickBtn = document.getElementById("pickBtn");
const clearBtn = document.getElementById("clearBtn");
const dropZone = document.getElementById("dropZone");
const fileList = document.getElementById("fileList");
const previewGrid = document.getElementById("previewGrid");
const previewZoomOut = document.getElementById("previewZoomOut");
const previewZoomIn = document.getElementById("previewZoomIn");
const previewZoomLabel = document.getElementById("previewZoomLabel");
const statusBox = document.getElementById("statusBox");
const libStatus = document.getElementById("libStatus");

const runMergeBtn = document.getElementById("runMerge");
const runSplitBtn = document.getElementById("runSplit");
const runRotateBtn = document.getElementById("runRotate");

const allPagesGrid = document.getElementById("allPagesGrid");
const editToolModeEl = document.getElementById("editToolMode");
const editZoomEl = document.getElementById("editZoom");
const toggleTextBoxesBtn = document.getElementById("toggleTextBoxesBtn");
const eraserWEl = document.getElementById("eraserW");
const eraserHEl = document.getElementById("eraserH");
const eraserWVal = document.getElementById("eraserWVal");
const eraserHVal = document.getElementById("eraserHVal");
const eraseExportModeEl = document.getElementById("eraseExportMode");
const runEraseDownloadBtn = document.getElementById("runEraseDownload");

const pdfToHtmlBtn = document.getElementById("pdfToHtmlBtn");
const htmlCoverModeEl = document.getElementById("htmlCoverMode");
const toggleHtmlCoverBtn = document.getElementById("toggleHtmlCoverBtn");
const resetHtmlPageBtn = document.getElementById("resetHtmlPageBtn");
const addHtmlRowBtn = document.getElementById("addHtmlRowBtn");
const printHtmlBtn = document.getElementById("printHtmlBtn");
const htmlDocContainer = document.getElementById("htmlDocContainer");

let selectedFiles = [];
let libsReady = false;
let previewScale = 1.0;
let highlightTextBoxes = true;
let htmlCoverVisible = true;

let erasePdfProxy = null;
let deletedPages = new Set();
let erasersByPage = {};
let textEditsByPage = {};

function setStatus(message, type = "info") {
  statusBox.classList.remove(
    "hidden",
    "border-amber-500/40",
    "bg-amber-500/10",
    "text-amber-200",
    "border-rose-500/40",
    "bg-rose-500/10",
    "text-rose-200",
    "border-emerald-500/40",
    "bg-emerald-500/10",
    "text-emerald-200"
  );
  if (type === "error") {
    statusBox.classList.add("border-rose-500/40", "bg-rose-500/10", "text-rose-200");
  } else if (type === "success") {
    statusBox.classList.add("border-emerald-500/40", "bg-emerald-500/10", "text-emerald-200");
  } else {
    statusBox.classList.add("border-amber-500/40", "bg-amber-500/10", "text-amber-200");
  }
  statusBox.textContent = message;
}

window.addEventListener("error", (ev) => {
  setStatus(`Error JS: ${ev.message || "Gagal memuat skrip"}`, "error");
});

window.addEventListener("unhandledrejection", (ev) => {
  setStatus(`Error proses: ${ev.reason?.message || ev.reason || "Promise gagal"}`, "error");
});

function loadScriptWithFallback(urls) {
  return new Promise((resolve, reject) => {
    let idx = 0;
    const tryNext = () => {
      if (idx >= urls.length) {
        reject(new Error(`Gagal memuat script dari semua CDN: ${urls.join(", ")}`));
        return;
      }
      const s = document.createElement("script");
      s.src = urls[idx++];
      s.async = true;
      s.onload = () => resolve(s.src);
      s.onerror = () => tryNext();
      document.head.appendChild(s);
    };
    tryNext();
  });
}

async function initLibraries() {
  try {
    await loadScriptWithFallback([
      "https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js",
      "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js"
    ]);
    await loadScriptWithFallback([
      "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js",
      "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js"
    ]);

    if (window.pdfjsLib) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    }

    libsReady = Boolean(window.PDFLib && window.pdfjsLib);
    if (libsReady) {
      libStatus.textContent = "Siap Digunakan";
      libStatus.className = "text-xs px-2.5 py-1 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30";
      if (selectedFiles[0]) {
        await renderPreview(selectedFiles[0]);
        await renderAllPagesEditor(selectedFiles[0]);
      }
    } else {
      throw new Error("PDFLib atau pdfjsLib tidak terdeteksi");
    }
  } catch (err) {
    libsReady = false;
    libStatus.textContent = "CDN Gagal Load";
    libStatus.className = "text-xs px-2.5 py-1 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30";
    setStatus(`Library PDF gagal dimuat: ${err.message}. Cek koneksi/firewall/adblocker.`, "error");
  }
}

// Tabs
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => {
      b.className = "tab-btn px-4 py-2 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 text-sm font-medium";
    });
    btn.className = "tab-btn px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium";

    document.querySelectorAll(".tool-panel").forEach((p) => p.classList.add("hidden"));
    const target = document.getElementById(`panel-${btn.dataset.tab}`);
    if (target) target.classList.remove("hidden");
  });
});

// Upload & Drag-Drop
pickBtn.addEventListener("click", () => fileInput.click());

fileInput.addEventListener("change", async (e) => {
  const incoming = Array.from(e.target.files || []);
  await addFiles(incoming);
  fileInput.value = "";
});

["dragenter", "dragover"].forEach((evt) => {
  dropZone.addEventListener(evt, (e) => {
    e.preventDefault();
    dropZone.classList.add("border-indigo-500", "bg-indigo-950/20");
  });
});

["dragleave", "drop"].forEach((evt) => {
  dropZone.addEventListener(evt, (e) => {
    e.preventDefault();
    dropZone.classList.remove("border-indigo-500", "bg-indigo-950/20");
  });
});

dropZone.addEventListener("drop", async (e) => {
  const dropped = Array.from(e.dataTransfer?.files || []).filter(
    (f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")
  );
  if (!dropped.length) {
    setStatus("Harap drop file berformat PDF.", "error");
    return;
  }
  await addFiles(dropped);
});

clearBtn.addEventListener("click", () => {
  selectedFiles = [];
  erasePdfProxy = null;
  deletedPages = new Set();
  erasersByPage = {};
  textEditsByPage = {};
  fileInput.value = "";
  fileList.innerHTML = "";
  previewGrid.innerHTML = "";
  if (allPagesGrid) allPagesGrid.innerHTML = "";
  if (htmlDocContainer) {
    htmlDocContainer.innerHTML = '<p class="text-xs text-slate-500">Upload PDF lalu klik "PDF → HTML Editable".</p>';
  }
  statusBox.classList.add("hidden");
});

async function addFiles(files) {
  if (!files.length) return;
  selectedFiles = [...selectedFiles, ...files];
  renderFileList();
  await renderPreview(selectedFiles[0]);
  await renderAllPagesEditor(selectedFiles[0]);
  setStatus(`${selectedFiles.length} file PDF siap diproses.`, "info");
}

function renderFileList() {
  fileList.innerHTML = "";
  selectedFiles.forEach((f, i) => {
    const li = document.createElement("li");
    li.className = "flex items-center justify-between gap-2 bg-slate-950/80 border border-slate-800 rounded-lg px-3 py-2";

    const info = document.createElement("span");
    info.className = "truncate";
    info.textContent = `${i + 1}. ${f.name} (${(f.size / 1024).toFixed(1)} KB)`;

    const actions = document.createElement("div");
    actions.className = "flex items-center gap-1 shrink-0";

    const upBtn = document.createElement("button");
    upBtn.type = "button";
    upBtn.textContent = "↑";
    upBtn.className = "px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-xs";
    upBtn.disabled = i === 0;
    upBtn.addEventListener("click", async () => {
      [selectedFiles[i - 1], selectedFiles[i]] = [selectedFiles[i], selectedFiles[i - 1]];
      renderFileList();
      if (i === 1) {
        await renderPreview(selectedFiles[0]);
        await renderAllPagesEditor(selectedFiles[0]);
      }
    });

    const downBtn = document.createElement("button");
    downBtn.type = "button";
    downBtn.textContent = "↓";
    downBtn.className = "px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-xs";
    downBtn.disabled = i === selectedFiles.length - 1;
    downBtn.addEventListener("click", async () => {
      [selectedFiles[i], selectedFiles[i + 1]] = [selectedFiles[i + 1], selectedFiles[i]];
      renderFileList();
      if (i === 0) {
        await renderPreview(selectedFiles[0]);
        await renderAllPagesEditor(selectedFiles[0]);
      }
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.textContent = "×";
    delBtn.className = "px-2 py-0.5 rounded bg-rose-900/60 hover:bg-rose-800 text-xs";
    delBtn.addEventListener("click", async () => {
      selectedFiles.splice(i, 1);
      renderFileList();
      await renderPreview(selectedFiles[0]);
      await renderAllPagesEditor(selectedFiles[0]);
    });

    actions.append(upBtn, downBtn, delBtn);
    li.append(info, actions);
    fileList.appendChild(li);
  });
}

async function renderPreview(file) {
  previewGrid.innerHTML = "";
  if (previewZoomLabel) previewZoomLabel.textContent = `${Math.round(previewScale * 100)}%`;
  if (!file || !window.pdfjsLib) return;

  try {
    const buf = await file.arrayBuffer();
    const pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
    const maxPages = Math.min(pdf.numPages, 6);

    for (let i = 1; i <= maxPages; i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: 0.95 * previewScale });
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      canvas.className = "w-full rounded-xl border border-slate-800 bg-white shadow";
      await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
      previewGrid.appendChild(canvas);
    }
  } catch (err) {
    setStatus(`Preview gagal dirender: ${err.message}`, "error");
  }
}

previewZoomOut?.addEventListener("click", async () => {
  previewScale = Math.max(0.6, Number((previewScale - 0.2).toFixed(2)));
  if (selectedFiles[0]) await renderPreview(selectedFiles[0]);
});
previewZoomIn?.addEventListener("click", async () => {
  previewScale = Math.min(2.0, Number((previewScale + 0.2).toFixed(2)));
  if (selectedFiles[0]) await renderPreview(selectedFiles[0]);
});

function downloadBytes(bytes, filename) {
  const blob = new Blob([bytes], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function parseRanges(input, totalPages) {
  const pages = new Set();
  (input || "").split(",").forEach((part) => {
    const clean = part.trim();
    if (!clean) return;
    if (clean.includes("-")) {
      const [start, end] = clean.split("-").map(Number);
      if (Number.isFinite(start) && Number.isFinite(end)) {
        for (let i = Math.min(start, end); i <= Math.max(start, end); i++) {
          if (i >= 1 && i <= totalPages) pages.add(i - 1);
        }
      }
    } else {
      const p = Number(clean);
      if (Number.isFinite(p) && p >= 1 && p <= totalPages) pages.add(p - 1);
    }
  });
  return Array.from(pages).sort((a, b) => a - b);
}

async function withBusy(btn, fn) {
  if (!libsReady || !window.PDFLib) {
    setStatus("Library PDF belum siap. Tunggu beberapa detik atau refresh halaman.", "error");
    return;
  }
  btn.disabled = true;
  try {
    await fn();
  } catch (err) {
    setStatus(`Gagal memproses PDF: ${err.message}`, "error");
  } finally {
    btn.disabled = false;
  }
}

// Merge
runMergeBtn.addEventListener("click", () =>
  withBusy(runMergeBtn, async () => {
    if (selectedFiles.length < 2) {
      setStatus("Pilih minimal 2 file PDF untuk digabungkan.", "error");
      return;
    }
    setStatus("Menggabungkan PDF...", "info");
    const { PDFDocument } = window.PDFLib;
    const merged = await PDFDocument.create();

    for (const file of selectedFiles) {
      const src = await PDFDocument.load(await file.arrayBuffer());
      const copied = await merged.copyPages(src, src.getPageIndices());
      copied.forEach((p) => merged.addPage(p));
    }

    downloadBytes(await merged.save(), "merged.pdf");
    setStatus("Selesai! File merged.pdf berhasil diunduh.", "success");
  })
);

// Split
runSplitBtn.addEventListener("click", () =>
  withBusy(runSplitBtn, async () => {
    if (!selectedFiles[0]) {
      setStatus("Pilih minimal 1 file PDF terlebih dahulu.", "error");
      return;
    }
    const { PDFDocument } = window.PDFLib;
    const src = await PDFDocument.load(await selectedFiles[0].arrayBuffer());
    const rawRange = document.getElementById("pageRanges").value;
    const indices = parseRanges(rawRange, src.getPageCount());
    if (!indices.length) {
      setStatus(`Rentang halaman tidak valid (total halaman: ${src.getPageCount()}).`, "error");
      return;
    }

    setStatus("Mengekstrak halaman...", "info");
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, indices);
    copied.forEach((p) => out.addPage(p));

    downloadBytes(await out.save(), "extracted.pdf");
    setStatus("Selesai! File extracted.pdf berhasil diunduh.", "success");
  })
);

// Rotate
runRotateBtn.addEventListener("click", () =>
  withBusy(runRotateBtn, async () => {
    if (!selectedFiles[0]) {
      setStatus("Pilih minimal 1 file PDF terlebih dahulu.", "error");
      return;
    }
    const { PDFDocument, degrees } = window.PDFLib;
    const angle = Number(document.getElementById("rotateAngle").value);
    setStatus(`Memutar halaman ${angle}°...`, "info");

    const doc = await PDFDocument.load(await selectedFiles[0].arrayBuffer());
    doc.getPages().forEach((p) => p.setRotation(degrees(angle)));

    downloadBytes(await doc.save(), `rotated-${angle}.pdf`);
    setStatus(`Selesai! File rotated-${angle}.pdf berhasil diunduh.`, "success");
  })
);

// Edit PDF (Klik transparan tanpa geser & tanpa menutup garis border)
eraserWEl?.addEventListener("input", () => {
  eraserWVal.textContent = `${eraserWEl.value}px`;
});
eraserHEl?.addEventListener("input", () => {
  eraserHVal.textContent = `${eraserHEl.value}px`;
});
editZoomEl?.addEventListener("change", async () => {
  if (selectedFiles[0]) await renderAllPagesEditor(selectedFiles[0], true);
});
toggleTextBoxesBtn?.addEventListener("click", async () => {
  highlightTextBoxes = !highlightTextBoxes;
  toggleTextBoxesBtn.textContent = `Sorot Area Teks: ${highlightTextBoxes ? "ON" : "OFF"}`;
  if (selectedFiles[0]) await renderAllPagesEditor(selectedFiles[0], true);
});

async function renderAllPagesEditor(file, keepEdits = false) {
  if (!allPagesGrid) return;
  allPagesGrid.innerHTML = "";
  if (!keepEdits) {
    deletedPages = new Set();
    erasersByPage = {};
    textEditsByPage = {};
    erasePdfProxy = null;
  }

  if (!file || !window.pdfjsLib) return;

  try {
    if (!erasePdfProxy) {
      const buf = await file.arrayBuffer();
      erasePdfProxy = await window.pdfjsLib.getDocument({ data: buf }).promise;
    }

    const zoom = Number(editZoomEl?.value) || 1.35;

    for (let p = 1; p <= erasePdfProxy.numPages; p++) {
      const pageIndex = p - 1;
      const page = await erasePdfProxy.getPage(p);
      const viewport = page.getViewport({ scale: zoom });
      const baseViewport = page.getViewport({ scale: 1 });
      const textContent = await page.getTextContent();

      const card = document.createElement("div");
      card.className = "bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2 overflow-auto";
      if (deletedPages.has(pageIndex)) card.classList.add("opacity-40");

      const header = document.createElement("div");
      header.className = "flex items-center justify-between text-xs";

      const title = document.createElement("span");
      title.className = "font-medium text-slate-300";
      title.textContent = `Halaman ${p}`;

      const actions = document.createElement("div");
      actions.className = "flex items-center gap-1.5";

      const resetEditsBtn = document.createElement("button");
      resetEditsBtn.type = "button";
      resetEditsBtn.textContent = "Reset Edit Hal";
      resetEditsBtn.className = "px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200";

      const togglePageBtn = document.createElement("button");
      togglePageBtn.type = "button";
      togglePageBtn.textContent = deletedPages.has(pageIndex) ? "Batal Hapus" : "Hapus Hal";
      togglePageBtn.className = "px-2 py-1 rounded bg-rose-950 hover:bg-rose-900 text-rose-200 border border-rose-800";

      actions.append(resetEditsBtn, togglePageBtn);
      header.append(title, actions);

      const stage = document.createElement("div");
      stage.className = "relative select-none rounded border border-slate-800 bg-white inline-block";

      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      canvas.className = "block h-auto";
      await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;

      const layer = document.createElement("div");
      layer.className = "absolute inset-0";

      if (!textEditsByPage[pageIndex]) textEditsByPage[pageIndex] = {};

      const attachDrag = (handleEl, editObj, boxW, boxH, onMoveVisual) => {
        handleEl.addEventListener("pointerdown", (ev) => {
          if (deletedPages.has(pageIndex)) return;
          ev.stopPropagation();
          ev.preventDefault();

          const rect = layer.getBoundingClientRect();
          const startX = ev.clientX;
          const startY = ev.clientY;
          const origLeftPx = editObj.xPct * rect.width;
          const origTopPx = editObj.yPct * rect.height;

          let curLeftPx = origLeftPx;
          let curTopPx = origTopPx;

          const onMove = (moveEv) => {
            const dx = moveEv.clientX - startX;
            const dy = moveEv.clientY - startY;
            curLeftPx = Math.max(0, Math.min(rect.width - boxW, origLeftPx + dx));
            curTopPx = Math.max(0, Math.min(rect.height - boxH, origTopPx + dy));
            onMoveVisual(curLeftPx, curTopPx);
          };

          const onUp = () => {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);

            const dxPct = (curLeftPx - origLeftPx) / rect.width;
            const dyPct = (curTopPx - origTopPx) / rect.height;

            editObj.moved = true;
            editObj.xPct = curLeftPx / rect.width;
            editObj.yPct = curTopPx / rect.height;

            if (typeof editObj.baseLeftPt === "number") editObj.baseLeftPt += dxPct * baseViewport.width;
            if (typeof editObj.baseRightPt === "number") editObj.baseRightPt += dxPct * baseViewport.width;
            if (typeof editObj.baseBaselinePt === "number") editObj.baseBaselinePt -= dyPct * baseViewport.height;
            redrawLayer();
          };

          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", onUp);
        });
      };

      const redrawLayer = () => {
        layer.innerHTML = "";

        (erasersByPage[pageIndex] || []).forEach((m) => {
          const box = document.createElement("button");
          box.type = "button";
          box.title = "Klik untuk hapus eraser";
          box.className = "absolute z-10 bg-white/95 border border-rose-400/70 hover:border-rose-600";
          box.style.left = `calc(${m.xPct * 100}% + 1.5px)`;
          box.style.top = `calc(${m.yPct * 100}% + 1px)`;
          box.style.width = `max(2px, calc(${m.wPct * 100}% - 4px))`;
          box.style.height = `max(2px, calc(${m.hPct * 100}% - 2px))`;
          box.addEventListener("click", (ev) => {
            ev.stopPropagation();
            erasersByPage[pageIndex] = (erasersByPage[pageIndex] || []).filter((x) => x.id !== m.id);
            redrawLayer();
          });
          layer.appendChild(box);
        });

        Object.values(textEditsByPage[pageIndex]).forEach((editObj) => {
          const isDirty = editObj.newText !== editObj.originalText || editObj.moved;
          if (!isDirty) return;
          const origW = editObj.wPct * viewport.width;
          const insetLeft = 1.5;
          const insetRight = 2.5;
          const origMask = document.createElement("div");
          origMask.className = "absolute z-10 bg-white pointer-events-none";
          origMask.style.left = `${editObj.origXPct * viewport.width + insetLeft}px`;
          origMask.style.top = `${editObj.origYPct * viewport.height + 1}px`;
          origMask.style.width = `${Math.max(2, origW - insetLeft - insetRight)}px`;
          origMask.style.height = `${Math.max(3, editObj.hPct * viewport.height - 2)}px`;
          layer.appendChild(origMask);
        });

        textContent.items.forEach((item, idx) => {
          if (!item.str || !item.str.trim()) return;
          const tx = window.pdfjsLib.Util.transform(viewport.transform, item.transform);
          const fontHeight = Math.max(9, Math.hypot(tx[2], tx[3]));
          const origWidthPx = Math.max(12, (item.width || item.str.length * fontHeight * 0.5) * zoom);
          const leftPx = tx[4];
          const topPx = tx[5] - fontHeight;

          const baseTx = window.pdfjsLib.Util.transform(baseViewport.transform, item.transform);
          const baseFontPt = Math.max(6.5, Math.hypot(baseTx[2], baseTx[3]));
          const origWidthPt = Math.max(6, item.width || item.str.length * baseFontPt * 0.5);
          const baseLeftPt = baseTx[4];
          const baseRightPt = baseLeftPt + origWidthPt;
          const baseBaselinePt = baseViewport.height - baseTx[5];

          const runId = `${idx}-${item.str.slice(0, 12)}`;
          const editObj = textEditsByPage[pageIndex][runId];

          if (editObj) {
            const isDirty = editObj.newText !== editObj.originalText || editObj.moved;
            const boxH = Math.max(13, editObj.hPct * viewport.height);
            const origW = editObj.wPct * viewport.width;
            const boxW = Math.max(14, origW - 2);
            const curLeftPx = editObj.xPct * viewport.width + 1;
            const curTopPx = editObj.yPct * viewport.height;

            const wrap = document.createElement("div");
            wrap.style.left = `${curLeftPx}px`;
            wrap.style.top = `${curTopPx}px`;
            wrap.style.width = `${boxW}px`;
            wrap.style.height = `${boxH}px`;
            wrap.className = "group absolute z-20 box-border";

            const grip = document.createElement("span");
            grip.title = "Tahan untuk geser posisi";
            grip.textContent = "⋮";
            grip.className =
              "opacity-0 group-hover:opacity-100 focus-within:opacity-100 absolute -left-3 top-0 w-3 h-full flex items-center justify-center text-[10px] text-indigo-500 cursor-grab active:cursor-grabbing select-none";

            const input = document.createElement("input");
            input.type = "text";
            input.value = editObj.newText;
            input.dataset.runId = runId;
            const pxFont = Math.max(8, editObj.fontSizePt * zoom);
            input.style.fontSize = `${pxFont}px`;
            input.className = `box-border w-full h-full ${
              isDirty ? "bg-white text-slate-950" : "bg-transparent text-transparent caret-indigo-600"
            } font-medium px-0.5 m-0 border-0 outline outline-1 outline-indigo-400/50 -outline-offset-1 leading-none focus:outline-indigo-500 ${
              editObj.isNumeric ? "text-right" : "text-left"
            }`;

            input.addEventListener("pointerdown", (ev) => {
              ev.stopPropagation();
              if (ev.altKey) {
                attachDrag(grip, editObj, boxW, boxH, (l, t) => {
                  editObj.moved = true;
                  wrap.style.left = `${l}px`;
                  wrap.style.top = `${t}px`;
                });
              }
            });
            input.addEventListener("click", (ev) => ev.stopPropagation());
            input.addEventListener("input", () => {
              editObj.newText = input.value;
              editObj.isNumeric = /^[\d.,$+\-\s]+$/.test(input.value.trim());
              input.classList.toggle("text-right", editObj.isNumeric);
              input.classList.toggle("text-left", !editObj.isNumeric);
              const dirtyNow = editObj.newText !== editObj.originalText || editObj.moved;
              input.classList.toggle("bg-white", dirtyNow);
              input.classList.toggle("text-slate-950", dirtyNow);
              input.classList.toggle("bg-transparent", !dirtyNow);
              input.classList.toggle("text-transparent", !dirtyNow);
            });
            input.addEventListener("keydown", (ev) => {
              if (ev.key === "Escape") {
                delete textEditsByPage[pageIndex][runId];
                redrawLayer();
              }
            });

            attachDrag(grip, editObj, boxW, boxH, (l, t) => {
              editObj.moved = true;
              wrap.style.left = `${l}px`;
              wrap.style.top = `${t}px`;
            });

            wrap.append(grip, input);
            layer.appendChild(wrap);
          } else {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.title = item.str;
            btn.style.left = `${(leftPx / viewport.width) * 100}%`;
            btn.style.top = `${(topPx / viewport.height) * 100}%`;
            btn.style.width = `${(origWidthPx / viewport.width) * 100}%`;
            btn.style.height = `${Math.max(14, fontHeight)}px`;
            btn.className = highlightTextBoxes
              ? "absolute z-10 bg-transparent hover:bg-indigo-500/15 cursor-text p-0 m-0 border-0"
              : "absolute z-10 bg-transparent cursor-text p-0 m-0 border-0";

            btn.addEventListener("pointerdown", (ev) => {
              if (deletedPages.has(pageIndex) || editToolModeEl?.value === "erase") return;
              ev.stopPropagation();
            });

            btn.addEventListener("click", (ev) => {
              if (deletedPages.has(pageIndex) || editToolModeEl?.value === "erase") return;
              ev.stopPropagation();
              const xPct = leftPx / viewport.width;
              const yPct = topPx / viewport.height;
              textEditsByPage[pageIndex][runId] = {
                id: runId,
                originalText: item.str,
                newText: item.str,
                moved: false,
                origXPct: xPct,
                origYPct: yPct,
                xPct,
                yPct,
                wPct: origWidthPx / viewport.width,
                hPct: Math.max(0.015, fontHeight / viewport.height),
                baseLeftPt,
                baseRightPt,
                baseBaselinePt,
                fontSizePt: baseFontPt,
                isNumeric: /^[\d.,$+\-\s]+$/.test(item.str.trim())
              };
              redrawLayer();
              const target = layer.querySelector(`input[data-run-id="${CSS.escape(runId)}"]`);
              if (target) {
                target.focus();
                const len = target.value.length;
                target.setSelectionRange(len, len);
              }
            });
            layer.appendChild(btn);
          }
        });
      };

      layer.addEventListener("click", (ev) => {
        if (deletedPages.has(pageIndex) || ev.target !== layer) return;
        if (editToolModeEl?.value !== "erase") return;

        const rect = layer.getBoundingClientRect();
        const wPx = Number(eraserWEl?.value) || 110;
        const hPx = Number(eraserHEl?.value) || 22;
        const wPct = Math.min(0.95, wPx / rect.width);
        const hPct = Math.min(0.95, hPx / rect.height);
        const centerX = (ev.clientX - rect.left) / rect.width;
        const centerY = (ev.clientY - rect.top) / rect.height;

        if (!erasersByPage[pageIndex]) erasersByPage[pageIndex] = [];
        erasersByPage[pageIndex].push({
          id: `${Date.now()}-${Math.random()}`,
          xPct: Math.max(0, Math.min(1 - wPct, centerX - wPct / 2)),
          yPct: Math.max(0, Math.min(1 - hPct, centerY - hPct / 2)),
          wPct,
          hPct
        });
        redrawLayer();
      });

      redrawLayer();

      resetEditsBtn.addEventListener("click", () => {
        erasersByPage[pageIndex] = [];
        textEditsByPage[pageIndex] = {};
        redrawLayer();
      });

      togglePageBtn.addEventListener("click", () => {
        if (deletedPages.has(pageIndex)) {
          deletedPages.delete(pageIndex);
          card.classList.remove("opacity-40");
          togglePageBtn.textContent = "Hapus Hal";
        } else {
          deletedPages.add(pageIndex);
          card.classList.add("opacity-40");
          togglePageBtn.textContent = "Batal Hapus";
        }
      });

      stage.append(canvas, layer);
      card.append(header, stage);
      allPagesGrid.appendChild(card);
    }
  } catch (err) {
    setStatus(`Gagal memuat editor teks: ${err.message}`, "error");
  }
}

function sanitizePdfText(str) {
  return String(str || "").replace(/[^\x20-\x7E\u00A0-\u00FF]/g, " ");
}

runEraseDownloadBtn?.addEventListener("click", () =>
  withBusy(runEraseDownloadBtn, async () => {
    if (!selectedFiles[0] || !erasePdfProxy) {
      setStatus("Upload file PDF terlebih dahulu.", "error");
      return;
    }

    const mode = eraseExportModeEl?.value || "flatten";
    const baseName = selectedFiles[0].name.replace(/\.pdf$/i, "");

    if (mode === "flatten") {
      setStatus("Merender hasil edit secara permanen...", "info");
      const { PDFDocument } = window.PDFLib;
      const outDoc = await PDFDocument.create();

      for (let p = 1; p <= erasePdfProxy.numPages; p++) {
        const pageIndex = p - 1;
        if (deletedPages.has(pageIndex)) continue;

        const page = await erasePdfProxy.getPage(p);
        const scale = 2.0;
        const viewport = page.getViewport({ scale });
        const origViewport = page.getViewport({ scale: 1 });
        const tempCanvas = document.createElement("canvas");
        tempCanvas.width = viewport.width;
        tempCanvas.height = viewport.height;
        const ctx = tempCanvas.getContext("2d");
        await page.render({ canvasContext: ctx, viewport }).promise;

        ctx.fillStyle = "#ffffff";
        for (const m of erasersByPage[pageIndex] || []) {
          ctx.fillRect(
            m.xPct * tempCanvas.width + 1.5,
            m.yPct * tempCanvas.height + 1,
            Math.max(2, m.wPct * tempCanvas.width - 4),
            Math.max(2, m.hPct * tempCanvas.height - 2)
          );
        }

        const edits = Object.values(textEditsByPage[pageIndex] || {});
        for (const e of edits) {
          if (e.newText === e.originalText && !e.moved) continue;

          const clean = e.newText.trim();
          const origW = e.wPct * tempCanvas.width;
          const insetLeft = 1.5 * scale;
          const insetRight = 2.5 * scale;
          const mh = Math.max(6, e.hPct * tempCanvas.height - 2 * scale);

          ctx.fillStyle = "#ffffff";
          ctx.fillRect(
            e.origXPct * tempCanvas.width + insetLeft,
            e.origYPct * tempCanvas.height + scale,
            Math.max(4, origW - insetLeft - insetRight),
            mh
          );

          const mx = e.xPct * tempCanvas.width + insetLeft;
          const my = e.yPct * tempCanvas.height + scale;
          const mw = Math.max(4, origW - insetLeft - insetRight);
          ctx.fillRect(mx, my, mw, mh);

          if (clean) {
            let px = Math.max(9, e.fontSizePt * scale);
            ctx.font = `${px}px Helvetica, Arial, sans-serif`;
            const measuredW = ctx.measureText(clean).width;
            const maxAllowedW = Math.max(10, mw - 2);
            if (measuredW > maxAllowedW) {
              px = Math.max(7, px * (maxAllowedW / measuredW));
              ctx.font = `${px}px Helvetica, Arial, sans-serif`;
            }

            ctx.fillStyle = "#0f172a";
            ctx.textBaseline = "alphabetic";
            const baselineY = (origViewport.height - e.baseBaselinePt) * scale;

            if (e.isNumeric) {
              ctx.textAlign = "right";
              ctx.fillText(clean, mx + mw - 1, baselineY);
            } else {
              ctx.textAlign = "left";
              ctx.fillText(clean, mx + 1.5, baselineY);
            }
          }
        }

        const dataUrl = tempCanvas.toDataURL("image/jpeg", 0.94);
        const jpgBytes = Uint8Array.from(atob(dataUrl.split(",")[1]), (c) => c.charCodeAt(0));
        const embedded = await outDoc.embedJpg(jpgBytes);
        const outPage = outDoc.addPage([origViewport.width, origViewport.height]);
        outPage.drawImage(embedded, { x: 0, y: 0, width: origViewport.width, height: origViewport.height });
      }

      if (!outDoc.getPageCount()) {
        setStatus("Semua halaman ditandai hapus—tidak ada halaman tersisa.", "error");
        return;
      }

      downloadBytes(await outDoc.save(), `${baseName}-edited-flat.pdf`);
      setStatus("Selesai! PDF hasil edit permanen terunduh.", "success");
      return;
    }

    setStatus("Menerapkan edit teks & eraser ke PDF...", "info");
    const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
    const srcDoc = await PDFDocument.load(await selectedFiles[0].arrayBuffer());
    const keepIndices = srcDoc.getPageIndices().filter((idx) => !deletedPages.has(idx));

    if (!keepIndices.length) {
      setStatus("Semua halaman ditandai hapus—tidak ada halaman tersisa.", "error");
      return;
    }

    const outDoc = await PDFDocument.create();
    const font = await outDoc.embedFont(StandardFonts.Helvetica);
    const copied = await outDoc.copyPages(srcDoc, keepIndices);
    copied.forEach((p) => outDoc.addPage(p));

    keepIndices.forEach((origIdx, newIdx) => {
      const page = outDoc.getPage(newIdx);
      const { width, height } = page.getSize();

      for (const m of erasersByPage[origIdx] || []) {
        page.drawRectangle({
          x: m.xPct * width + 1.5,
          y: height - (m.yPct + m.hPct) * height + 1,
          width: Math.max(2, m.wPct * width - 4),
          height: Math.max(2, m.hPct * height - 2),
          color: rgb(1, 1, 1)
        });
      }

      const edits = Object.values(textEditsByPage[origIdx] || {});
      for (const e of edits) {
        if (e.newText === e.originalText && !e.moved) continue;

        const origW = e.wPct * width;
        const insetLeft = 1.5;
        const insetRight = 2.5;
        const boxH = Math.max(4, e.hPct * height - 2);
        const boxW = Math.max(4, origW - insetLeft - insetRight);

        page.drawRectangle({
          x: e.origXPct * width + insetLeft,
          y: height - (e.origYPct + e.hPct) * height + 1,
          width: boxW,
          height: boxH,
          color: rgb(1, 1, 1)
        });

        const boxX = e.xPct * width + insetLeft;
        const boxY = height - (e.yPct + e.hPct) * height + 1;
        page.drawRectangle({
          x: boxX,
          y: boxY,
          width: boxW,
          height: boxH,
          color: rgb(1, 1, 1)
        });

        const clean = sanitizePdfText(e.newText).trim();
        if (clean) {
          let size = Math.max(6.5, Math.min(48, Number(e.fontSizePt) || 9.5));
          let textW = font.widthOfTextAtSize(clean, size);
          const maxAllowedW = Math.max(8, boxW - 2);
          if (textW > maxAllowedW) {
            size = Math.max(6, size * (maxAllowedW / textW));
            textW = font.widthOfTextAtSize(clean, size);
          }

          const drawX = e.isNumeric ? boxX + boxW - 1 - textW : boxX + 1.5;
          const drawY = typeof e.baseBaselinePt === "number" ? e.baseBaselinePt : boxY + 1;

          page.drawText(clean, {
            x: Math.max(boxX, drawX),
            y: drawY,
            size,
            font,
            color: rgb(0.08, 0.1, 0.14)
          });
        }
      }
    });

    downloadBytes(await outDoc.save(), `${baseName}-edited.pdf`);
    setStatus("Selesai! PDF hasil edit terunduh.", "success");
  })
);

// HTML Editable (Anti-Ghost Solid Cover + Fleksibel + Anchor Kanan)
function parseNum(val) {
  const n = Number(String(val || "").replace(/,/g, "").trim());
  return Number.isFinite(n) ? n : 0;
}

function fmtNum(n, decimals = 2) {
  return n.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

function getCoverConfig(mode, isNum, role) {
  if (mode === "wide") {
    return {
      insetLeft: isNum ? 14 : 1.5,
      insetRight: isNum ? 2 : 2.5,
      padTop: 1,
      padBottom: 1,
      expandLeft: isNum ? 18 : 6
    };
  }
  if (mode === "slim") {
    return {
      insetLeft: isNum ? 2 : 1,
      insetRight: 2.5,
      padTop: 1,
      padBottom: 1,
      expandLeft: isNum ? 6 : 2
    };
  }
  const isAmount = role === "amount";
  return {
    insetLeft: isAmount ? 10 : isNum ? 6 : 1.5,
    insetRight: 2.5,
    padTop: 1,
    padBottom: 1,
    expandLeft: isAmount ? 24 : isNum ? 12 : 4
  };
}

function syncBoxAndMask(entry, mode) {
  const { box, mask, pageWidth, origLeft, origTop, origWidth, origHeight, fontSize, isNum, role, initialText } = entry;
  const cfg = getCoverConfig(mode, isNum, role);
  const currentText = (box.textContent || "").trim();
  const isDirty = currentText !== initialText.trim();

  const measurer = syncBoxAndMask._canvas || (syncBoxAndMask._canvas = document.createElement("canvas"));
  const mctx = measurer.getContext("2d");
  mctx.font = `${fontSize}px Helvetica, Arial, sans-serif`;
  const textPx = Math.max(origWidth, mctx.measureText(currentText || " ").width + 6);

  const boxTop = origTop - cfg.padTop;
  const boxHeight = Math.max(12, origHeight + cfg.padTop + cfg.padBottom);

  if (isNum) {
    const rightAnchor = Math.min(pageWidth - 2.5, origLeft + origWidth);
    const flexWidth = isDirty ? Math.max(origWidth, textPx + 4) : origWidth;

    box.style.left = "auto";
    box.style.right = `${Math.max(0, pageWidth - rightAnchor)}px`;
    box.style.top = `${boxTop}px`;
    box.style.width = `${flexWidth}px`;
    box.style.height = `${boxHeight}px`;

    const maskRight = Math.max(0, pageWidth - (rightAnchor - cfg.insetRight));
    const maskWidth = isDirty
      ? Math.min(rightAnchor, flexWidth + cfg.expandLeft)
      : Math.max(4, origWidth - cfg.insetLeft);

    mask.style.left = "auto";
    mask.style.right = `${maskRight}px`;
    mask.style.top = `${boxTop}px`;
    mask.style.width = `${maskWidth}px`;
    mask.style.height = `${boxHeight}px`;
  } else {
    const flexWidth = isDirty ? Math.max(origWidth, textPx + 4) : origWidth;
    const boxLeft = Math.max(0, origLeft - 1);

    box.style.right = "auto";
    box.style.left = `${boxLeft}px`;
    box.style.top = `${boxTop}px`;
    box.style.width = `${flexWidth}px`;
    box.style.height = `${boxHeight}px`;

    const maskLeft = Math.max(0, boxLeft + cfg.insetLeft);
    const maskWidth = isDirty
      ? Math.max(origWidth, flexWidth + cfg.expandLeft)
      : Math.max(4, origWidth - cfg.insetRight);

    mask.style.right = "auto";
    mask.style.left = `${maskLeft}px`;
    mask.style.top = `${boxTop}px`;
    mask.style.width = `${maskWidth}px`;
    mask.style.height = `${boxHeight}px`;
  }

  if (!htmlCoverVisible) {
    mask.style.background = "transparent";
    box.style.color = "transparent";
  } else {
    mask.style.background = "#ffffff";
    box.style.color = "#0f172a";
  }
}

function recalcTemplateTotals(pageEl) {
  if (!pageEl || !pageEl._entries) return;
  const entries = pageEl._entries;
  const qtyItems = entries.filter((e) => e.role === "qty");
  const priceItems = entries.filter((e) => e.role === "price");
  const amtItems = entries.filter((e) => e.role === "amount");

  qtyItems.forEach((qEntry) => {
    const pEntry = priceItems.find((x) => Math.abs(x.origTop - qEntry.origTop) <= 5);
    const aEntry = amtItems.find((x) => Math.abs(x.origTop - qEntry.origTop) <= 5);
    if (pEntry && aEntry && document.activeElement !== aEntry.box) {
      const qty = parseNum(qEntry.box.textContent);
      const price = parseNum(pEntry.box.textContent);
      if (qty > 0 && price > 0) {
        aEntry.box.textContent = fmtNum(qty * price, 2);
        syncBoxAndMask(aEntry, htmlCoverModeEl?.value || "auto");
      }
    }
  });
}

pdfToHtmlBtn?.addEventListener("click", async () => {
  if (!selectedFiles[0] || !window.pdfjsLib) {
    setStatus("Upload PDF terlebih dahulu.", "error");
    return;
  }

  setStatus("Membangun template HTML dengan cover fleksibel...", "info");
  const buf = await selectedFiles[0].arrayBuffer();
  const pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
  const coverMode = htmlCoverModeEl?.value || "auto";

  htmlDocContainer.innerHTML = "";

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const scale = 1.25;
    const viewport = page.getViewport({ scale });
    const textContent = await page.getTextContent();

    const bgCanvas = document.createElement("canvas");
    bgCanvas.width = viewport.width;
    bgCanvas.height = viewport.height;
    const bgCtx = bgCanvas.getContext("2d");
    await page.render({ canvasContext: bgCtx, viewport }).promise;
    const bgUrl = bgCanvas.toDataURL("image/jpeg", 0.92);

    const pageWrap = document.createElement("div");
    pageWrap.dataset.htmlPage = String(p);
    pageWrap.className = "relative mx-auto mb-6 border border-slate-300 shadow bg-white overflow-hidden";
    pageWrap.style.width = `${viewport.width}px`;
    pageWrap.style.height = `${viewport.height}px`;

    const bgImg = document.createElement("img");
    bgImg.src = bgUrl;
    bgImg.alt = `Halaman ${p}`;
    bgImg.className = "block w-full h-full select-none pointer-events-none";
    pageWrap.appendChild(bgImg);

    const maskLayer = document.createElement("div");
    maskLayer.className = "absolute inset-0 pointer-events-none";

    const textLayer = document.createElement("div");
    textLayer.className = "absolute inset-0";

    const colHints = { qtyX: null, priceX: null, amtX: null };
    textContent.items.forEach((it) => {
      const s = (it.str || "").toUpperCase();
      const x = window.pdfjsLib.Util.transform(viewport.transform, it.transform)[4];
      if (s.includes("QTY")) colHints.qtyX = x;
      if (s.includes("UNIT") || s.includes("PRICE")) colHints.priceX = x;
      if (s.includes("AMOUNT")) colHints.amtX = x;
    });

    const entries = [];

    textContent.items.forEach((item) => {
      if (!item.str || !item.str.trim()) return;
      const tx = window.pdfjsLib.Util.transform(viewport.transform, item.transform);
      const fontSize = Math.max(8, Math.hypot(tx[2], tx[3]));
      const origLeft = tx[4];
      const origTop = tx[5] - fontSize;
      const origWidth = Math.max(18, (item.width || item.str.length * fontSize * 0.5) * scale);
      const origHeight = Math.max(12, fontSize * 1.25);

      const isNum = /^[\d.,]+$/.test(item.str.trim());
      let role = "text";
      if (isNum) {
        if (colHints.amtX !== null && Math.abs(origLeft - colHints.amtX) < 90) role = "amount";
        else if (colHints.priceX !== null && Math.abs(origLeft - colHints.priceX) < 80) role = "price";
        else if (colHints.qtyX !== null && Math.abs(origLeft - colHints.qtyX) < 80) role = "qty";
      }

      const mask = document.createElement("div");
      mask.className = "absolute pointer-events-none";
      maskLayer.appendChild(mask);

      const box = document.createElement("div");
      box.contentEditable = "true";
      box.dataset.htmlText = "1";
      box.textContent = item.str;
      box.className =
        "absolute text-slate-950 leading-none outline-none focus:bg-indigo-500/10 focus:ring-1 focus:ring-indigo-500 rounded-[1px] whitespace-nowrap";
      box.style.fontSize = `${fontSize}px`;
      box.style.fontFamily = "Helvetica, Arial, sans-serif";
      box.style.textAlign = isNum ? "right" : "left";

      const entry = {
        box,
        mask,
        pageWidth: viewport.width,
        origLeft,
        origTop,
        origWidth,
        origHeight,
        fontSize,
        isNum,
        role,
        initialText: item.str
      };

      syncBoxAndMask(entry, coverMode);

      box.addEventListener("input", () => {
        syncBoxAndMask(entry, htmlCoverModeEl?.value || "auto");
        recalcTemplateTotals(pageWrap);
      });

      entries.push(entry);
      textLayer.appendChild(box);
    });

    pageWrap._entries = entries;
    pageWrap.append(maskLayer, textLayer);
    htmlDocContainer.appendChild(pageWrap);
  }

  setStatus("Template HTML siap! Cover solid mencegah teks ganda saat di-edit.", "success");
});

toggleHtmlCoverBtn?.addEventListener("click", () => {
  htmlCoverVisible = !htmlCoverVisible;
  toggleHtmlCoverBtn.textContent = `Cover: ${htmlCoverVisible ? "ON" : "OFF"}`;
  const mode = htmlCoverModeEl?.value || "auto";
  htmlDocContainer?.querySelectorAll("[data-html-page]").forEach((pageEl) => {
    (pageEl._entries || []).forEach((entry) => syncBoxAndMask(entry, mode));
  });
});

htmlCoverModeEl?.addEventListener("change", () => {
  const mode = htmlCoverModeEl.value || "auto";
  htmlDocContainer?.querySelectorAll("[data-html-page]").forEach((pageEl) => {
    (pageEl._entries || []).forEach((entry) => syncBoxAndMask(entry, mode));
  });
});

resetHtmlPageBtn?.addEventListener("click", () => {
  const mode = htmlCoverModeEl?.value || "auto";
  htmlDocContainer?.querySelectorAll("[data-html-page]").forEach((pageEl) => {
    (pageEl._entries || []).forEach((entry) => {
      entry.box.textContent = entry.initialText;
      syncBoxAndMask(entry, mode);
    });
    recalcTemplateTotals(pageEl);
  });
  setStatus("Semua teks di template HTML dikembalikan ke nilai awal.", "info");
});

addHtmlRowBtn?.addEventListener("click", () => {
  const firstPage = htmlDocContainer?.querySelector("[data-html-page]");
  if (!firstPage) return;
  const box = document.createElement("div");
  box.contentEditable = "true";
  box.dataset.htmlText = "1";
  box.textContent = "Teks baru";
  box.className = "absolute text-slate-950 bg-white/95 px-1 border border-indigo-400 text-xs whitespace-nowrap";
  box.style.left = "40px";
  box.style.top = "40px";
  firstPage.appendChild(box);
});

printHtmlBtn?.addEventListener("click", () => {
  const content = htmlDocContainer?.innerHTML;
  if (!content) return;
  const win = window.open("", "_blank");
  if (!win) return;
  win.document.write(`
    <!doctype html>
    <html>
      <head>
        <title>Export HTML Template</title>
        <style>
          @page { margin: 0; }
          body { margin: 0; padding: 12px; background: #fff; font-family: Helvetica, Arial, sans-serif; }
          [data-html-page] { page-break-after: always; }
          [data-html-page]:last-child { page-break-after: auto; }
        </style>
      </head>
      <body>${content}</body>
    </html>
  `);
  win.document.close();
  win.focus();
  win.print();
});

initLibraries();
