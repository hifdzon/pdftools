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
const editHtmlLayoutBtn = document.getElementById("editHtmlLayoutBtn");
const resetHtmlPageBtn = document.getElementById("resetHtmlPageBtn");
const addHtmlRowBtn = document.getElementById("addHtmlRowBtn");
const printHtmlBtn = document.getElementById("printHtmlBtn");
const htmlDocContainer = document.getElementById("htmlDocContainer");

const htmlSelectedBar = document.getElementById("htmlSelectedBar");
const selCoverW = document.getElementById("selCoverW");
const selCoverH = document.getElementById("selCoverH");
const selCoverWVal = document.getElementById("selCoverWVal");
const selCoverHVal = document.getElementById("selCoverHVal");
const selAlignBtn = document.getElementById("selAlignBtn");
const selDeleteBtn = document.getElementById("selDeleteBtn");

let selectedFiles = [];
let libsReady = false;
let previewScale = 1.0;
let highlightTextBoxes = true;
let htmlCoverVisible = true;
let htmlLayoutMode = false;
let selectedEntry = null;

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
      b.className = "tab-btn pill-btn bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-700";
    });
    btn.className = "tab-btn pill-btn bg-indigo-600 text-white ring-2 ring-indigo-300/60";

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
  selectedEntry = null;
  htmlSelectedBar?.classList.add("hidden");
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

// Edit PDF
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

      const redrawLayer = () => {
        layer.innerHTML = "";
        (erasersByPage[pageIndex] || []).forEach((m) => {
          const box = document.createElement("button");
          box.type = "button";
          box.className = "absolute z-10 bg-white/95 border border-rose-400/70";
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

        textContent.items.forEach((item, idx) => {
          if (!item.str || !item.str.trim()) return;
          const tx = window.pdfjsLib.Util.transform(viewport.transform, item.transform);
          const fontHeight = Math.max(9, Math.hypot(tx[2], tx[3]));
          const origWidthPx = Math.max(12, (item.width || item.str.length * fontHeight * 0.5) * zoom);
          const leftPx = tx[4];
          const topPx = tx[5] - fontHeight;
          const runId = `${idx}-${item.str.slice(0, 12)}`;
          const editObj = textEditsByPage[pageIndex][runId];

          if (editObj) {
            const input = document.createElement("input");
            input.type = "text";
            input.value = editObj.newText;
            input.style.left = `${leftPx}px`;
            input.style.top = `${topPx}px`;
            input.style.width = `${Math.max(18, origWidthPx)}px`;
            input.style.height = `${Math.max(14, fontHeight)}px`;
            input.style.fontSize = `${Math.max(8, editObj.fontSizePt * zoom)}px`;
            input.className = "absolute z-20 bg-white text-slate-950 px-0.5 ring-1 ring-indigo-500";
            input.addEventListener("input", () => {
              editObj.newText = input.value;
            });
            layer.appendChild(input);
          } else {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.style.left = `${(leftPx / viewport.width) * 100}%`;
            btn.style.top = `${(topPx / viewport.height) * 100}%`;
            btn.style.width = `${(origWidthPx / viewport.width) * 100}%`;
            btn.style.height = `${Math.max(14, fontHeight)}px`;
            btn.className = highlightTextBoxes
              ? "absolute z-10 bg-transparent hover:bg-indigo-500/15 cursor-text"
              : "absolute z-10 bg-transparent cursor-text";
            btn.addEventListener("click", (ev) => {
              if (deletedPages.has(pageIndex) || editToolModeEl?.value === "erase") return;
              ev.stopPropagation();
              const baseTx = window.pdfjsLib.Util.transform(baseViewport.transform, item.transform);
              textEditsByPage[pageIndex][runId] = {
                originalText: item.str,
                newText: item.str,
                fontSizePt: Math.max(6.5, Math.hypot(baseTx[2], baseTx[3]))
              };
              redrawLayer();
            });
            layer.appendChild(btn);
          }
        });
      };

      layer.addEventListener("click", (ev) => {
        if (deletedPages.has(pageIndex) || ev.target !== layer || editToolModeEl?.value !== "erase") return;
        const rect = layer.getBoundingClientRect();
        const wPct = Math.min(0.95, (Number(eraserWEl?.value) || 110) / rect.width);
        const hPct = Math.min(0.95, (Number(eraserHEl?.value) || 22) / rect.height);
        const cx = (ev.clientX - rect.left) / rect.width;
        const cy = (ev.clientY - rect.top) / rect.height;
        if (!erasersByPage[pageIndex]) erasersByPage[pageIndex] = [];
        erasersByPage[pageIndex].push({
          id: `${Date.now()}-${Math.random()}`,
          xPct: Math.max(0, Math.min(1 - wPct, cx - wPct / 2)),
          yPct: Math.max(0, Math.min(1 - hPct, cy - hPct / 2)),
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

runEraseDownloadBtn?.addEventListener("click", () =>
  withBusy(runEraseDownloadBtn, async () => {
    if (!selectedFiles[0] || !erasePdfProxy) {
      setStatus("Upload file PDF terlebih dahulu.", "error");
      return;
    }
    const baseName = selectedFiles[0].name.replace(/\.pdf$/i, "");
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
        ctx.fillRect(m.xPct * tempCanvas.width, m.yPct * tempCanvas.height, m.wPct * tempCanvas.width, m.hPct * tempCanvas.height);
      }

      const dataUrl = tempCanvas.toDataURL("image/jpeg", 0.94);
      const jpgBytes = Uint8Array.from(atob(dataUrl.split(",")[1]), (c) => c.charCodeAt(0));
      const embedded = await outDoc.embedJpg(jpgBytes);
      const outPage = outDoc.addPage([origViewport.width, origViewport.height]);
      outPage.drawImage(embedded, { x: 0, y: 0, width: origViewport.width, height: origViewport.height });
    }

    downloadBytes(await outDoc.save(), `${baseName}-edited.pdf`);
    setStatus("Selesai! PDF hasil edit terunduh.", "success");
  })
);

// HTML Editable (Cover Geser X/Y + Atur Panjang/Tinggi + Kontrol Terpilih)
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

function mergeNearbyTextItems(items, viewport, scale) {
  const mapped = items
    .filter((it) => it.str && it.str.trim())
    .map((it) => {
      const tx = window.pdfjsLib.Util.transform(viewport.transform, it.transform);
      const fontSize = Math.max(8, Math.hypot(tx[2], tx[3]));
      const left = tx[4];
      const top = tx[5] - fontSize;
      const width = Math.max(14, (it.width || it.str.length * fontSize * 0.5) * scale);
      return {
        str: it.str.trim(),
        left,
        top,
        right: left + width,
        height: Math.max(13, fontSize * 1.25),
        fontSize
      };
    });

  mapped.sort((a, b) => a.top - b.top || a.left - b.left);
  const merged = [];

  for (const cur of mapped) {
    const prev = merged[merged.length - 1];
    const sameLine = prev && Math.abs(prev.top - cur.top) <= 4.5;
    const closeX = prev && cur.left - prev.right <= 8;
    const bothNum = prev && /^[\d.,]+$/.test(prev.str) && /^[\d.,]+$/.test(cur.str);

    if (sameLine && closeX && bothNum) {
      prev.str = `${prev.str}${cur.str}`;
      prev.right = Math.max(prev.right, cur.right);
      prev.height = Math.max(prev.height, cur.height);
    } else {
      merged.push({ ...cur });
    }
  }
  return merged;
}

function syncSelectedBar() {
  if (!htmlSelectedBar) return;
  if (!selectedEntry) {
    htmlSelectedBar.classList.add("hidden");
    htmlSelectedBar.classList.remove("flex");
    return;
  }
  htmlSelectedBar.classList.remove("hidden");
  htmlSelectedBar.classList.add("flex");

  const w = Math.round(selectedEntry.state.w);
  const h = Math.round(selectedEntry.state.h);
  if (selCoverW) selCoverW.value = String(Math.max(18, Math.min(420, w)));
  if (selCoverH) selCoverH.value = String(Math.max(12, Math.min(120, h)));
  if (selCoverWVal) selCoverWVal.textContent = `${w}px`;
  if (selCoverHVal) selCoverHVal.textContent = `${h}px`;
  if (selAlignBtn) {
    selAlignBtn.textContent = selectedEntry.state.isNum ? "Rata: Kanan" : "Rata: Kiri";
  }
}

function selectEntry(entry) {
  if (selectedEntry && selectedEntry.wrap) {
    selectedEntry.wrap.classList.remove("ring-2", "ring-amber-400");
  }
  selectedEntry = entry;
  if (selectedEntry && selectedEntry.wrap) {
    selectedEntry.wrap.classList.add("ring-2", "ring-amber-400");
  }
  syncSelectedBar();
}

function applyEntryLayout(entry) {
  const { wrap, mask, box, handleMove, handleResizeL, handleResizeR, handleResizeB, state } = entry;
  const x = Math.max(0, Math.min(state.pageWidth - 20, state.x));
  const y = Math.max(0, Math.min(state.pageHeight - 14, state.y));
  const w = Math.max(18, Math.min(state.pageWidth - x, state.w));
  const h = Math.max(12, Math.min(state.pageHeight - y, state.h));
  state.x = x;
  state.y = y;
  state.w = w;
  state.h = h;

  mask.style.left = `${x}px`;
  mask.style.top = `${y}px`;
  mask.style.width = `${w}px`;
  mask.style.height = `${h}px`;
  mask.style.background = htmlCoverVisible ? "#ffffff" : "transparent";

  wrap.style.left = `${x}px`;
  wrap.style.top = `${y}px`;
  wrap.style.width = `${w}px`;
  wrap.style.height = `${h}px`;

  box.style.color = htmlCoverVisible ? "#0f172a" : "transparent";
  box.style.textAlign = state.isNum ? "right" : "left";
  box.contentEditable = htmlLayoutMode ? "false" : "true";

  const showHandles = htmlLayoutMode ? "flex" : "none";
  handleMove.style.display = showHandles;
  handleResizeL.style.display = showHandles;
  handleResizeR.style.display = showHandles;
  handleResizeB.style.display = showHandles;

  wrap.classList.toggle("ring-1", htmlLayoutMode);
  wrap.classList.toggle("ring-indigo-500", htmlLayoutMode);
  wrap.classList.toggle("bg-indigo-500/5", htmlLayoutMode);

  if (selectedEntry === entry) syncSelectedBar();
}

function bindDragAndResize(entry) {
  const startPointerAction = (mode, ev) => {
    if (!htmlLayoutMode) return;
    ev.preventDefault();
    ev.stopPropagation();
    selectEntry(entry);

    const startX = ev.clientX;
    const startY = ev.clientY;
    const s0 = { ...entry.state };

    const onMove = (moveEv) => {
      const dx = moveEv.clientX - startX;
      const dy = moveEv.clientY - startY;

      if (mode === "move") {
        entry.state.x = s0.x + dx;
        entry.state.y = s0.y + dy;
      } else if (mode === "resizeR") {
        entry.state.w = s0.w + dx;
      } else if (mode === "resizeL") {
        const nextX = s0.x + dx;
        const delta = nextX - s0.x;
        entry.state.x = nextX;
        entry.state.w = s0.w - delta;
      } else if (mode === "resizeB") {
        entry.state.h = s0.h + dy;
      }
      applyEntryLayout(entry);
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  entry.wrap.addEventListener("pointerdown", (ev) => {
    if (!htmlLayoutMode) return;
    ev.stopPropagation();
    selectEntry(entry);
  });

  entry.handleMove.addEventListener("pointerdown", (ev) => startPointerAction("move", ev));
  entry.handleResizeR.addEventListener("pointerdown", (ev) => startPointerAction("resizeR", ev));
  entry.handleResizeL.addEventListener("pointerdown", (ev) => startPointerAction("resizeL", ev));
  entry.handleResizeB.addEventListener("pointerdown", (ev) => startPointerAction("resizeB", ev));
}

function recalcTemplateTotals(pageEl) {
  if (!pageEl || !pageEl._entries) return;
  const entries = pageEl._entries;
  const qtyItems = entries.filter((e) => e.state.role === "qty");
  const priceItems = entries.filter((e) => e.state.role === "price");
  const amtItems = entries.filter((e) => e.state.role === "amount");

  qtyItems.forEach((qEntry) => {
    const pEntry = priceItems.find((x) => Math.abs(x.state.y - qEntry.state.y) <= 7);
    const aEntry = amtItems.find((x) => Math.abs(x.state.y - qEntry.state.y) <= 7);
    if (pEntry && aEntry && document.activeElement !== aEntry.box) {
      const qty = parseNum(qEntry.box.textContent);
      const price = parseNum(pEntry.box.textContent);
      if (qty > 0 && price > 0) {
        aEntry.box.textContent = fmtNum(qty * price, 2);
      }
    }
  });
}

function createEditableEntry(pageWrap, maskLayer, textLayer, cfg) {
  const mask = document.createElement("div");
  mask.className = "absolute pointer-events-none rounded-[1px]";
  maskLayer.appendChild(mask);

  const wrap = document.createElement("div");
  wrap.className = "absolute select-none group";

  const box = document.createElement("div");
  box.contentEditable = "true";
  box.dataset.htmlText = "1";
  box.textContent = cfg.text;
  box.className =
    "w-full h-full text-slate-950 leading-tight outline-none focus:bg-indigo-500/10 focus:ring-1 focus:ring-indigo-500 rounded-[1px] whitespace-nowrap px-0.5";
  box.style.fontSize = `${cfg.fontSize}px`;
  box.style.fontFamily = "Helvetica, Arial, sans-serif";

  const handleMove = document.createElement("button");
  handleMove.type = "button";
  handleMove.title = "Geser posisi";
  handleMove.textContent = "✥";
  handleMove.className =
    "html-layout-handle hidden items-center justify-center absolute -top-3.5 left-0 w-4 h-3.5 rounded bg-indigo-600 text-white text-[9px] cursor-grab active:cursor-grabbing shadow";

  const handleResizeL = document.createElement("div");
  handleResizeL.className =
    "html-layout-handle hidden absolute top-0 -left-1 w-2 h-full cursor-ew-resize bg-indigo-500/40 hover:bg-indigo-600";

  const handleResizeR = document.createElement("div");
  handleResizeR.className =
    "html-layout-handle hidden absolute top-0 -right-1 w-2 h-full cursor-ew-resize bg-indigo-500/40 hover:bg-indigo-600";

  const handleResizeB = document.createElement("div");
  handleResizeB.className =
    "html-layout-handle hidden absolute -bottom-1 left-0 w-full h-1.5 cursor-ns-resize bg-indigo-500/40 hover:bg-indigo-600";

  wrap.append(box, handleMove, handleResizeL, handleResizeR, handleResizeB);
  textLayer.appendChild(wrap);

  const entry = {
    pageWrap,
    wrap,
    mask,
    box,
    handleMove,
    handleResizeL,
    handleResizeR,
    handleResizeB,
    initialText: cfg.text,
    state: {
      pageWidth: cfg.pageWidth,
      pageHeight: cfg.pageHeight,
      x: cfg.x,
      y: cfg.y,
      w: cfg.w,
      h: cfg.h,
      isNum: cfg.isNum,
      role: cfg.role
    }
  };

  bindDragAndResize(entry);
  applyEntryLayout(entry);

  box.addEventListener("input", () => {
    recalcTemplateTotals(pageWrap);
  });

  return entry;
}

pdfToHtmlBtn?.addEventListener("click", async () => {
  if (!selectedFiles[0] || !window.pdfjsLib) {
    setStatus("Upload PDF terlebih dahulu.", "error");
    return;
  }

  setStatus("Membangun template HTML interaktif...", "info");
  const buf = await selectedFiles[0].arrayBuffer();
  const pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;

  selectedEntry = null;
  syncSelectedBar();
  htmlDocContainer.innerHTML = "";

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const scale = 1.25;
    const viewport = page.getViewport({ scale });
    const textContent = await page.getTextContent();

    const bgCanvas = document.createElement("canvas");
    bgCanvas.width = viewport.width;
    bgCanvas.height = viewport.height;
    await page.render({ canvasContext: bgCanvas.getContext("2d"), viewport }).promise;
    const bgUrl = bgCanvas.toDataURL("image/jpeg", 0.94);

    const pageWrap = document.createElement("div");
    pageWrap.dataset.htmlPage = String(p);
    pageWrap.className = "relative mx-auto mb-6 border border-slate-300 shadow bg-white overflow-visible";
    pageWrap.style.width = `${viewport.width}px`;
    pageWrap.style.height = `${viewport.height}px`;

    const bgImg = document.createElement("img");
    bgImg.src = bgUrl;
    bgImg.alt = `Halaman ${p}`;
    bgImg.className = "block w-full h-full select-none pointer-events-none";
    pageWrap.appendChild(bgImg);

    const maskLayer = document.createElement("div");
    maskLayer.className = "absolute inset-0 pointer-events-none z-10";

    const textLayer = document.createElement("div");
    textLayer.className = "absolute inset-0 z-20";

    const mergedItems = mergeNearbyTextItems(textContent.items, viewport, scale);
    const entries = [];

    mergedItems.forEach((item) => {
      const isNum = /^[\d.,]+$/.test(item.str);
      const padX = isNum ? 6 : 2;
      const padY = 1.5;
      const w = Math.max(22, item.right - item.left + padX * 2);
      const h = Math.max(14, item.height + padY * 2);
      const x = isNum ? item.right - w + padX : item.left - padX;
      const y = item.top - padY;

      const entry = createEditableEntry(pageWrap, maskLayer, textLayer, {
        text: item.str,
        fontSize: item.fontSize,
        pageWidth: viewport.width,
        pageHeight: viewport.height,
        x,
        y,
        w,
        h,
        isNum,
        role: isNum ? "num" : "text"
      });
      entries.push(entry);
    });

    pageWrap._entries = entries;
    pageWrap.append(maskLayer, textLayer);
    htmlDocContainer.appendChild(pageWrap);
  }

  setStatus('Template HTML siap. Klik "Geser & Resize: OFF" untuk menggeser atau mengatur panjang cover.', "success");
});

editHtmlLayoutBtn?.addEventListener("click", () => {
  htmlLayoutMode = !htmlLayoutMode;
  editHtmlLayoutBtn.textContent = `Geser & Resize: ${htmlLayoutMode ? "ON" : "OFF"}`;
  editHtmlLayoutBtn.className = htmlLayoutMode
    ? "pill-btn bg-amber-400 text-slate-950 ring-2 ring-amber-200/70"
    : "pill-btn bg-amber-600/90 hover:bg-amber-500 text-white";

  htmlDocContainer?.querySelectorAll("[data-html-page]").forEach((pageEl) => {
    (pageEl._entries || []).forEach((entry) => applyEntryLayout(entry));
  });

  if (!htmlLayoutMode) {
    selectEntry(null);
  }
});

selCoverW?.addEventListener("input", () => {
  if (!selectedEntry) return;
  selectedEntry.state.w = Number(selCoverW.value) || selectedEntry.state.w;
  applyEntryLayout(selectedEntry);
});

selCoverH?.addEventListener("input", () => {
  if (!selectedEntry) return;
  selectedEntry.state.h = Number(selCoverH.value) || selectedEntry.state.h;
  applyEntryLayout(selectedEntry);
});

selAlignBtn?.addEventListener("click", () => {
  if (!selectedEntry) return;
  selectedEntry.state.isNum = !selectedEntry.state.isNum;
  applyEntryLayout(selectedEntry);
});

selDeleteBtn?.addEventListener("click", () => {
  if (!selectedEntry) return;
  const entry = selectedEntry;
  entry.wrap.remove();
  entry.mask.remove();
  if (entry.pageWrap && Array.isArray(entry.pageWrap._entries)) {
    entry.pageWrap._entries = entry.pageWrap._entries.filter((x) => x !== entry);
  }
  selectEntry(null);
});

toggleHtmlCoverBtn?.addEventListener("click", () => {
  htmlCoverVisible = !htmlCoverVisible;
  toggleHtmlCoverBtn.textContent = `Cover: ${htmlCoverVisible ? "ON" : "OFF"}`;
  htmlDocContainer?.querySelectorAll("[data-html-page]").forEach((pageEl) => {
    (pageEl._entries || []).forEach((entry) => applyEntryLayout(entry));
  });
});

htmlCoverModeEl?.addEventListener("change", () => {
  const mode = htmlCoverModeEl.value;
  const extraW = mode === "wide" ? 18 : mode === "slim" ? -6 : 0;
  htmlDocContainer?.querySelectorAll("[data-html-page]").forEach((pageEl) => {
    (pageEl._entries || []).forEach((entry) => {
      if (extraW !== 0) entry.state.w = Math.max(18, entry.state.w + extraW);
      applyEntryLayout(entry);
    });
  });
});

resetHtmlPageBtn?.addEventListener("click", () => {
  htmlDocContainer?.querySelectorAll("[data-html-page]").forEach((pageEl) => {
    (pageEl._entries || []).forEach((entry) => {
      entry.box.textContent = entry.initialText;
      applyEntryLayout(entry);
    });
    recalcTemplateTotals(pageEl);
  });
  setStatus("Semua teks di template HTML dikembalikan ke nilai awal.", "info");
});

addHtmlRowBtn?.addEventListener("click", () => {
  const firstPage = htmlDocContainer?.querySelector("[data-html-page]");
  if (!firstPage) return;
  const maskLayer = firstPage.querySelector("div:nth-of-type(1)");
  const textLayer = firstPage.querySelector("div:nth-of-type(2)");
  if (!maskLayer || !textLayer) return;

  const pageWidth = parseFloat(firstPage.style.width) || 740;
  const pageHeight = parseFloat(firstPage.style.height) || 1050;
  const entry = createEditableEntry(firstPage, maskLayer, textLayer, {
    text: "Teks baru",
    fontSize: 11,
    pageWidth,
    pageHeight,
    x: 40,
    y: 40,
    w: 110,
    h: 20,
    isNum: false,
    role: "text"
  });
  firstPage._entries = firstPage._entries || [];
  firstPage._entries.push(entry);
  if (htmlLayoutMode) selectEntry(entry);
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
          .html-layout-handle { display: none !important; }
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
