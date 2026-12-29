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

let selectedFiles = [];
let libsReady = false;
let previewScale = 1.0;
let highlightTextBoxes = true;

let erasePdfProxy = null;
let deletedPages = new Set();
let erasersByPage = {};
let textEditsByPage = {};
let activeEditDrag = null;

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

// Edit PDF (Inline Text +/- Karakter, +/- Font Size, Drag Handle, Simetris Export)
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
      stage.className = "relative select-none overflow-hidden rounded border border-slate-800 bg-white inline-block";

      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      canvas.className = "block h-auto";
      await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;

      const layer = document.createElement("div");
      layer.className = "absolute inset-0";

      if (!textEditsByPage[pageIndex]) textEditsByPage[pageIndex] = {};

      const redrawLayer = () => {
        layer.innerHTML = "";

        // 1. Eraser manual
        (erasersByPage[pageIndex] || []).forEach((m) => {
          const box = document.createElement("button");
          box.type = "button";
          box.title = "Klik untuk hapus eraser";
          box.className = "absolute bg-white/95 border border-rose-400/70 hover:border-rose-600";
          box.style.left = `${m.xPct * 100}%`;
          box.style.top = `${m.yPct * 100}%`;
          box.style.width = `${m.wPct * 100}%`;
          box.style.height = `${m.hPct * 100}%`;
          box.addEventListener("click", (ev) => {
            ev.stopPropagation();
            erasersByPage[pageIndex] = (erasersByPage[pageIndex] || []).filter((x) => x.id !== m.id);
            redrawLayer();
          });
          layer.appendChild(box);
        });

        // 2. Mask simetris untuk teks yang sedang diedit (di koordinat asli)
        Object.values(textEditsByPage[pageIndex]).forEach((editObj) => {
          const maskEl = document.createElement("div");
          maskEl.className = "absolute bg-white pointer-events-none";
          maskEl.style.left = `${editObj.maskX * 100}%`;
          maskEl.style.top = `${editObj.maskY * 100}%`;
          maskEl.style.width = `${editObj.maskW * 100}%`;
          maskEl.style.height = `${editObj.maskH * 100}%`;
          layer.appendChild(maskEl);
        });

        // 3. Text-layer click-to-replace items
        textContent.items.forEach((item, idx) => {
          if (!item.str || !item.str.trim()) return;
          const tx = window.pdfjsLib.Util.transform(viewport.transform, item.transform);
          const fontHeight = Math.max(8, Math.hypot(tx[2], tx[3]));
          const widthPx = Math.max(18, (item.width || item.str.length * fontHeight * 0.52) * zoom);
          const leftPx = tx[4];
          const topPx = tx[5] - fontHeight;

          const baseTx = window.pdfjsLib.Util.transform(baseViewport.transform, item.transform);
          const baseFontPt = Math.max(6.5, Math.hypot(baseTx[2], baseTx[3]));
          const baseLeftPt = baseTx[4];
          const baseBaselinePt = baseViewport.height - baseTx[5];

          const runId = `${idx}-${item.str.slice(0, 12)}`;
          const editObj = textEditsByPage[pageIndex][runId];

          if (editObj) {
            const wrap = document.createElement("div");
            wrap.style.left = `${editObj.xPct * 100}%`;
            wrap.style.top = `${editObj.yPct * 100}%`;
            wrap.className = "absolute inline-flex items-center bg-white border border-indigo-500/90 shadow-sm max-w-[95%]";

            const handle = document.createElement("button");
            handle.type = "button";
            handle.title = "Geser posisi teks";
            handle.textContent = "⋮⋮";
            handle.className = "px-1 py-0.5 text-[10px] leading-none text-indigo-700 bg-indigo-50 hover:bg-indigo-100 cursor-grab active:cursor-grabbing border-r border-indigo-300 shrink-0";

            const decCharBtn = document.createElement("button");
            decCharBtn.type = "button";
            decCharBtn.title = "Kurangi 1 karakter di akhir";
            decCharBtn.textContent = "⌫";
            decCharBtn.className = "px-1 text-[10px] leading-none text-slate-700 hover:bg-slate-100 border-r border-slate-200 shrink-0";

            const addSpaceBtn = document.createElement("button");
            addSpaceBtn.type = "button";
            addSpaceBtn.title = "Tambah spasi di akhir";
            addSpaceBtn.textContent = "+";
            addSpaceBtn.className = "px-1 text-[10px] leading-none text-emerald-700 hover:bg-emerald-50 border-r border-slate-200 shrink-0";

            const fontMinusBtn = document.createElement("button");
            fontMinusBtn.type = "button";
            fontMinusBtn.title = "Perkecil ukuran huruf";
            fontMinusBtn.textContent = "A-";
            fontMinusBtn.className = "px-1 text-[9px] leading-none text-slate-700 hover:bg-slate-100 border-r border-slate-200 shrink-0";

            const fontPlusBtn = document.createElement("button");
            fontPlusBtn.type = "button";
            fontPlusBtn.title = "Perbesar ukuran huruf";
            fontPlusBtn.textContent = "A+";
            fontPlusBtn.className = "px-1 text-[9px] leading-none text-slate-700 hover:bg-slate-100 border-r border-slate-200 shrink-0";

            const input = document.createElement("input");
            input.type = "text";
            input.value = editObj.newText;
            input.placeholder = "(dihapus)";
            const syncInputStyle = () => {
              const pxFont = Math.max(8, editObj.fontSizePt * zoom);
              input.style.fontSize = `${pxFont}px`;
              input.style.height = `${Math.max(16, editObj.maskH * viewport.height)}px`;
              const cellW = Math.max(36, editObj.maskW * viewport.width);
              input.style.width = `${editObj.isNumeric ? cellW : Math.min(240, Math.max(cellW, editObj.newText.length * pxFont * 0.58))}px`;
              input.className = `bg-transparent text-slate-950 font-medium px-1 leading-none focus:outline-none ${
                editObj.isNumeric ? "text-right" : "text-left"
              }`;
            };
            syncInputStyle();

            const delBtn = document.createElement("button");
            delBtn.type = "button";
            delBtn.title = "Batalkan edit teks ini";
            delBtn.textContent = "×";
            delBtn.className = "px-1 text-[11px] leading-none text-rose-700 hover:bg-rose-50 border-l border-slate-200 shrink-0";

            input.addEventListener("click", (ev) => ev.stopPropagation());
            input.addEventListener("input", () => {
              editObj.newText = input.value;
              editObj.isNumeric = /^[\d.,$+\-\s]+$/.test(input.value.trim());
              syncInputStyle();
            });
            input.addEventListener("keydown", (ev) => {
              if (ev.key === "Escape") {
                delete textEditsByPage[pageIndex][runId];
                redrawLayer();
              }
            });

            decCharBtn.addEventListener("click", (ev) => {
              ev.stopPropagation();
              editObj.newText = editObj.newText.slice(0, -1);
              editObj.isNumeric = /^[\d.,$+\-\s]+$/.test(editObj.newText.trim());
              input.value = editObj.newText;
              syncInputStyle();
              input.focus();
            });

            addSpaceBtn.addEventListener("click", (ev) => {
              ev.stopPropagation();
              editObj.newText = `${editObj.newText} `;
              input.value = editObj.newText;
              syncInputStyle();
              input.focus();
            });

            fontMinusBtn.addEventListener("click", (ev) => {
              ev.stopPropagation();
              editObj.fontSizePt = Math.max(6.5, Number((editObj.fontSizePt - 0.5).toFixed(1)));
              syncInputStyle();
            });

            fontPlusBtn.addEventListener("click", (ev) => {
              ev.stopPropagation();
              editObj.fontSizePt = Math.min(48, Number((editObj.fontSizePt + 0.5).toFixed(1)));
              syncInputStyle();
            });

            delBtn.addEventListener("click", (ev) => {
              ev.stopPropagation();
              delete textEditsByPage[pageIndex][runId];
              redrawLayer();
            });

            handle.addEventListener("pointerdown", (ev) => {
              ev.stopPropagation();
              handle.setPointerCapture(ev.pointerId);
              const rect = layer.getBoundingClientRect();
              activeEditDrag = {
                editObj,
                rect,
                offsetX: ev.clientX - (rect.left + editObj.xPct * rect.width),
                offsetY: ev.clientY - (rect.top + editObj.yPct * rect.height)
              };
            });

            handle.addEventListener("pointermove", (ev) => {
              if (!activeEditDrag || activeEditDrag.editObj !== editObj) return;
              const { rect, offsetX, offsetY } = activeEditDrag;
              const nx = (ev.clientX - rect.left - offsetX) / rect.width;
              const ny = (ev.clientY - rect.top - offsetY) / rect.height;
              editObj.xPct = Math.max(0, Math.min(0.95, nx));
              editObj.yPct = Math.max(0, Math.min(0.96, ny));
              wrap.style.left = `${editObj.xPct * 100}%`;
              wrap.style.top = `${editObj.yPct * 100}%`;
            });

            handle.addEventListener("pointerup", () => {
              activeEditDrag = null;
            });

            wrap.append(handle, decCharBtn, addSpaceBtn, fontMinusBtn, fontPlusBtn, input, delBtn);
            layer.appendChild(wrap);
          } else {
            const slot = document.createElement("div");
            slot.style.left = `${(leftPx / viewport.width) * 100}%`;
            slot.style.top = `${(topPx / viewport.height) * 100}%`;
            slot.style.width = `${(widthPx / viewport.width) * 100}%`;
            slot.style.minHeight = `${(fontHeight / viewport.height) * 100}%`;
            slot.className = "absolute flex items-center";

            const btn = document.createElement("button");
            btn.type = "button";
            btn.title = `Klik untuk edit: "${item.str}"`;
            btn.className = highlightTextBoxes
              ? "w-full h-full bg-transparent hover:bg-indigo-500/20 border border-transparent hover:border-indigo-500 cursor-text"
              : "w-full h-full bg-transparent cursor-text";
            btn.addEventListener("click", (ev) => {
              if (deletedPages.has(pageIndex) || editToolModeEl?.value === "erase") return;
              ev.stopPropagation();
              const xPct = leftPx / viewport.width;
              const yPct = topPx / viewport.height;
              const wPct = widthPx / viewport.width;
              const hPct = Math.max(0.015, fontHeight / viewport.height);
              textEditsByPage[pageIndex][runId] = {
                id: runId,
                originalText: item.str,
                newText: item.str,
                maskX: xPct,
                maskY: yPct,
                maskW: wPct,
                maskH: hPct,
                xPct,
                yPct,
                wPct,
                hPct,
                baseLeftPt,
                baseBaselinePt,
                fontSizePt: baseFontPt,
                isNumeric: /^[\d.,$+\-\s]+$/.test(item.str.trim())
              };
              redrawLayer();
              const inputs = layer.querySelectorAll("input");
              const lastInput = inputs[inputs.length - 1];
              if (lastInput) {
                lastInput.focus();
                lastInput.select();
              }
            });
            slot.appendChild(btn);
            layer.appendChild(slot);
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

    const mode = eraseExportModeEl?.value || "overlay";
    const baseName = selectedFiles[0].name.replace(/\.pdf$/i, "");

    if (mode === "flatten") {
      setStatus("Merender hasil edit secara permanen...", "info");
      const { PDFDocument } = window.PDFLib;
      const outDoc = await PDFDocument.create();

      for (let p = 1; p <= erasePdfProxy.numPages; p++) {
        const pageIndex = p - 1;
        if (deletedPages.has(pageIndex)) continue;

        const page = await erasePdfProxy.getPage(p);
        const viewport = page.getViewport({ scale: 2.0 });
        const origViewport = page.getViewport({ scale: 1 });
        const tempCanvas = document.createElement("canvas");
        tempCanvas.width = viewport.width;
        tempCanvas.height = viewport.height;
        const ctx = tempCanvas.getContext("2d");
        await page.render({ canvasContext: ctx, viewport }).promise;

        ctx.fillStyle = "#ffffff";
        for (const m of erasersByPage[pageIndex] || []) {
          ctx.fillRect(
            m.xPct * tempCanvas.width + 2,
            m.yPct * tempCanvas.height + 2,
            Math.max(2, m.wPct * tempCanvas.width - 4),
            Math.max(2, m.hPct * tempCanvas.height - 4)
          );
        }

        const edits = Object.values(textEditsByPage[pageIndex] || {});
        for (const e of edits) {
          const padX = 2;
          const padY = 1.5;
          const mx = e.maskX * tempCanvas.width + padX;
          const my = e.maskY * tempCanvas.height + padY;
          const mw = Math.max(4, e.maskW * tempCanvas.width - padX * 2);
          const mh = Math.max(4, e.maskH * tempCanvas.height - padY * 2);

          ctx.fillStyle = "#ffffff";
          ctx.fillRect(mx, my, mw, mh);

          const clean = e.newText.trim();
          if (clean) {
            const px = Math.max(10, e.fontSizePt * (viewport.width / origViewport.width));
            ctx.font = `${px}px Helvetica, Arial, sans-serif`;
            ctx.fillStyle = "#0f172a";
            ctx.textBaseline = "bottom";
            const moved = Math.abs(e.xPct - e.maskX) > 0.003 || Math.abs(e.yPct - e.maskY) > 0.003;
            const baselineY = moved
              ? (e.yPct + e.maskH) * tempCanvas.height - 1
              : (origViewport.height - e.baseBaselinePt) * (viewport.height / origViewport.height);
            if (!moved && e.isNumeric) {
              ctx.textAlign = "right";
              ctx.fillText(clean, mx + mw, baselineY);
            } else {
              ctx.textAlign = "left";
              ctx.fillText(clean, moved ? e.xPct * tempCanvas.width + 2 : mx, baselineY);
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
          x: m.xPct * width + 1,
          y: height - (m.yPct + m.hPct) * height + 1,
          width: Math.max(2, m.wPct * width - 2),
          height: Math.max(2, m.hPct * height - 2),
          color: rgb(1, 1, 1)
        });
      }

      const edits = Object.values(textEditsByPage[origIdx] || {});
      for (const e of edits) {
        const padX = 1.5;
        const padY = 1.0;
        const maskX = e.maskX * width + padX;
        const maskW = Math.max(4, e.maskW * width - padX * 2);
        const maskH = Math.max(4, e.maskH * height - padY * 2);
        const maskY = height - (e.maskY + e.maskH) * height + padY;

        page.drawRectangle({
          x: maskX,
          y: maskY,
          width: maskW,
          height: maskH,
          color: rgb(1, 1, 1)
        });

        const clean = sanitizePdfText(e.newText).trim();
        if (clean) {
          const size = Math.max(6.5, Math.min(48, Number(e.fontSizePt) || 9.5));
          const textW = font.widthOfTextAtSize(clean, size);
          const moved = Math.abs(e.xPct - e.maskX) > 0.003 || Math.abs(e.yPct - e.maskY) > 0.003;
          const drawY = moved
            ? height - (e.yPct + e.maskH) * height + padY
            : (typeof e.baseBaselinePt === "number" ? e.baseBaselinePt : maskY);
          const drawX = moved
            ? e.xPct * width + padX
            : (e.isNumeric ? Math.max(maskX, maskX + maskW - textW) : maskX);

          page.drawText(clean, {
            x: drawX,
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

initLibraries();
