const fileInput = document.getElementById("fileInput");
const pickBtn = document.getElementById("pickBtn");
const clearBtn = document.getElementById("clearBtn");
const dropZone = document.getElementById("dropZone");
const fileList = document.getElementById("fileList");
const previewGrid = document.getElementById("previewGrid");
const statusBox = document.getElementById("statusBox");
const libStatus = document.getElementById("libStatus");

const runMergeBtn = document.getElementById("runMerge");
const runSplitBtn = document.getElementById("runSplit");
const runRotateBtn = document.getElementById("runRotate");

const allPagesGrid = document.getElementById("allPagesGrid");
const eraserWEl = document.getElementById("eraserW");
const eraserHEl = document.getElementById("eraserH");
const eraserWVal = document.getElementById("eraserWVal");
const eraserHVal = document.getElementById("eraserHVal");
const eraseExportModeEl = document.getElementById("eraseExportMode");
const runEraseDownloadBtn = document.getElementById("runEraseDownload");

let selectedFiles = [];
let libsReady = false;

let erasePdfProxy = null;
let deletedPages = new Set();
let erasersByPage = {};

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
    upBtn.title = "Naikkan urutan";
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
    downBtn.title = "Turunkan urutan";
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
    delBtn.title = "Hapus file";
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
  if (!file || !window.pdfjsLib) return;

  try {
    const buf = await file.arrayBuffer();
    const pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
    const maxPages = Math.min(pdf.numPages, 8);

    for (let i = 1; i <= maxPages; i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: 0.35 });
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      canvas.className = "w-full rounded-lg border border-slate-800 bg-white";
      await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
      previewGrid.appendChild(canvas);
    }
  } catch (err) {
    setStatus(`Preview gagal dirender: ${err.message}`, "error");
  }
}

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

// Edit PDF (Seluruh halaman + Klik-Hapus + Hapus Halaman)
eraserWEl?.addEventListener("input", () => {
  eraserWVal.textContent = `${eraserWEl.value}px`;
});
eraserHEl?.addEventListener("input", () => {
  eraserHVal.textContent = `${eraserHEl.value}px`;
});

async function renderAllPagesEditor(file) {
  if (!allPagesGrid) return;
  allPagesGrid.innerHTML = "";
  deletedPages = new Set();
  erasersByPage = {};
  erasePdfProxy = null;

  if (!file || !window.pdfjsLib) return;

  try {
    const buf = await file.arrayBuffer();
    erasePdfProxy = await window.pdfjsLib.getDocument({ data: buf }).promise;

    for (let p = 1; p <= erasePdfProxy.numPages; p++) {
      const pageIndex = p - 1;
      const page = await erasePdfProxy.getPage(p);
      const viewport = page.getViewport({ scale: 0.75 });

      const card = document.createElement("div");
      card.className = "bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2";

      const header = document.createElement("div");
      header.className = "flex items-center justify-between text-xs";

      const title = document.createElement("span");
      title.className = "font-medium text-slate-300";
      title.textContent = `Halaman ${p}`;

      const actions = document.createElement("div");
      actions.className = "flex items-center gap-1.5";

      const undoBtn = document.createElement("button");
      undoBtn.type = "button";
      undoBtn.textContent = "Undo Mask";
      undoBtn.className = "px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200";

      const togglePageBtn = document.createElement("button");
      togglePageBtn.type = "button";
      togglePageBtn.textContent = "Hapus Hal";
      togglePageBtn.className = "px-2 py-1 rounded bg-rose-950 hover:bg-rose-900 text-rose-200 border border-rose-800";

      actions.append(undoBtn, togglePageBtn);
      header.append(title, actions);

      const stage = document.createElement("div");
      stage.className = "relative select-none cursor-crosshair overflow-hidden rounded border border-slate-800 bg-white";

      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      canvas.className = "block w-full h-auto";
      await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;

      const layer = document.createElement("div");
      layer.className = "absolute inset-0";

      const redrawMasks = () => {
        layer.innerHTML = "";
        const masks = erasersByPage[pageIndex] || [];
        masks.forEach((m) => {
          const box = document.createElement("button");
          box.type = "button";
          box.title = "Klik untuk hapus mask ini";
          box.className = "absolute bg-white border border-rose-400/70 hover:border-rose-600 opacity-95";
          box.style.left = `${m.xPct * 100}%`;
          box.style.top = `${m.yPct * 100}%`;
          box.style.width = `${m.wPct * 100}%`;
          box.style.height = `${m.hPct * 100}%`;
          box.addEventListener("click", (ev) => {
            ev.stopPropagation();
            erasersByPage[pageIndex] = (erasersByPage[pageIndex] || []).filter((x) => x.id !== m.id);
            redrawMasks();
          });
          layer.appendChild(box);
        });
      };

      layer.addEventListener("click", (ev) => {
        if (deletedPages.has(pageIndex) || ev.target !== layer) return;
        const rect = layer.getBoundingClientRect();
        const wPx = Number(eraserWEl?.value) || 110;
        const hPx = Number(eraserHEl?.value) || 24;

        const wPct = Math.min(0.95, wPx / rect.width);
        const hPct = Math.min(0.95, hPx / rect.height);
        const centerX = (ev.clientX - rect.left) / rect.width;
        const centerY = (ev.clientY - rect.top) / rect.height;

        const xPct = Math.max(0, Math.min(1 - wPct, centerX - wPct / 2));
        const yPct = Math.max(0, Math.min(1 - hPct, centerY - hPct / 2));

        if (!erasersByPage[pageIndex]) erasersByPage[pageIndex] = [];
        erasersByPage[pageIndex].push({
          id: `${Date.now()}-${Math.random()}`,
          xPct,
          yPct,
          wPct,
          hPct
        });
        redrawMasks();
      });

      undoBtn.addEventListener("click", () => {
        if (!erasersByPage[pageIndex]?.length) return;
        erasersByPage[pageIndex].pop();
        redrawMasks();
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
    setStatus(`Gagal memuat editor semua halaman: ${err.message}`, "error");
  }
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
      setStatus("Merender & menghapus area secara permanen...", "info");
      const { PDFDocument } = window.PDFLib;
      const outDoc = await PDFDocument.create();

      for (let p = 1; p <= erasePdfProxy.numPages; p++) {
        const pageIndex = p - 1;
        if (deletedPages.has(pageIndex)) continue;

        const page = await erasePdfProxy.getPage(p);
        const viewport = page.getViewport({ scale: 1.5 });
        const tempCanvas = document.createElement("canvas");
        tempCanvas.width = viewport.width;
        tempCanvas.height = viewport.height;
        const ctx = tempCanvas.getContext("2d");
        await page.render({ canvasContext: ctx, viewport }).promise;

        ctx.fillStyle = "#ffffff";
        for (const m of erasersByPage[pageIndex] || []) {
          ctx.fillRect(
            m.xPct * tempCanvas.width,
            m.yPct * tempCanvas.height,
            m.wPct * tempCanvas.width,
            m.hPct * tempCanvas.height
          );
        }

        const dataUrl = tempCanvas.toDataURL("image/jpeg", 0.92);
        const jpgBytes = Uint8Array.from(atob(dataUrl.split(",")[1]), (c) => c.charCodeAt(0));
        const embedded = await outDoc.embedJpg(jpgBytes);

        const origViewport = page.getViewport({ scale: 1 });
        const outPage = outDoc.addPage([origViewport.width, origViewport.height]);
        outPage.drawImage(embedded, {
          x: 0,
          y: 0,
          width: origViewport.width,
          height: origViewport.height
        });
      }

      if (!outDoc.getPageCount()) {
        setStatus("Semua halaman ditandai hapus—tidak ada halaman tersisa.", "error");
        return;
      }

      downloadBytes(await outDoc.save(), `${baseName}-cleaned-flat.pdf`);
      setStatus("Selesai! PDF hasil hapus permanen terunduh.", "success");
      return;
    }

    setStatus("Menerapkan mask & membuang halaman terpilih...", "info");
    const { PDFDocument, rgb } = window.PDFLib;
    const srcDoc = await PDFDocument.load(await selectedFiles[0].arrayBuffer());
    const keepIndices = srcDoc
      .getPageIndices()
      .filter((idx) => !deletedPages.has(idx));

    if (!keepIndices.length) {
      setStatus("Semua halaman ditandai hapus—tidak ada halaman tersisa.", "error");
      return;
    }

    const outDoc = await PDFDocument.create();
    const copied = await outDoc.copyPages(srcDoc, keepIndices);
    copied.forEach((p) => outDoc.addPage(p));

    keepIndices.forEach((origIdx, newIdx) => {
      const masks = erasersByPage[origIdx] || [];
      if (!masks.length) return;
      const page = outDoc.getPage(newIdx);
      const { width, height } = page.getSize();
      for (const m of masks) {
        page.drawRectangle({
          x: m.xPct * width,
          y: height - (m.yPct + m.hPct) * height,
          width: m.wPct * width,
          height: m.hPct * height,
          color: rgb(1, 1, 1)
        });
      }
    });

    downloadBytes(await outDoc.save(), `${baseName}-edited.pdf`);
    setStatus("Selesai! PDF hasil edit terunduh.", "success");
  })
);

initLibraries();
