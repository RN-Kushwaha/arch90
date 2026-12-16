// Arch90 integration for the Mozilla PDF.js 5.6.205 generic viewer.
document.addEventListener("webviewerloaded", async () => {
  const app = window.PDFViewerApplication;
  window.PDFViewerApplicationOptions.setAll({
    defaultUrl: "", disablePreferences: true, defaultZoomValue: "page-width", workerSrc: "/api/pdf-assets/build/pdf.worker.min.mjs",
    cMapUrl: "/api/pdf-assets/cmaps/", standardFontDataUrl: "/api/pdf-assets/standard_fonts/",
    iccUrl: "/api/pdf-assets/iccs/", wasmUrl: "/api/pdf-assets/wasm/",
    enableScripting: false, isEvalSupported: false, disableStream: true, disableAutoFetch: true,
  });

  const get = (id) => document.getElementById(id);
  const legacy = location.pathname === "/pdf-reader/viewer.html";
  const key = decodeURIComponent(location.pathname.slice("/pdf-reader/".length));
  const id = legacy ? new URLSearchParams(location.search).get("book")
    : /^[a-f0-9]{64}$/.test(key) ? "public-pdf-" + key : key;
  if (legacy && id) {
    const clean = id.replace(/^public-pdf-([a-f0-9]{64})$/, "$1");
    history.replaceState(history.state, "", "/pdf-reader/" + encodeURIComponent(clean) + location.hash);
  }
  const positionKey = "arch90:reading-page:" + id;
  let resumePage;
  function remember(page) {
    if (!documentRef || app.pdfDocument !== documentRef || !Number.isSafeInteger(page) || page < 1) return;
    try { localStorage.setItem(positionKey, String(page)); } catch { /* Storage may be disabled. */ }
  }

  const dialog = get("readingDialog");
  const status = get("readingStatus");
  const error = get("readerError");
  const progress = get("studyProgress");
  let book, file, documentRef, busy = false;

  async function loadBook() {
    const response = await fetch("/api/study?" + new URLSearchParams({ view: "book", id }), { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not open this book.");
    return result;
  }

  function showMarks() {
    const list = get("marks");
    list.replaceChildren();
    for (const [index, mark] of book.bookmarks.entries()) {
      const item = document.createElement("li");
      const jump = document.createElement("button");
      jump.textContent = mark.label + " · p. " + mark.page;
      jump.onclick = () => { app.page = Math.min(mark.page, app.pagesCount); dialog.close(); };
      const remove = document.createElement("button");
      remove.textContent = "Remove";
      remove.setAttribute("aria-label", "Remove bookmark " + mark.label);
      remove.onclick = () => save({ bookmarks: book.bookmarks.filter((_, i) => i !== index) });
      item.append(jump, remove);
      list.append(item);
    }
    get("readingMeter").max = Math.max(1, app.pagesCount);
    get("readingMeter").value = app.page;
    get("readingPage").textContent = "Page " + app.page + " of " + app.pagesCount +
      (book.lastPage ? " · Saved position: " + book.lastPage : "");
  }

  async function save(change) {
    if (busy || app.pdfDocument !== documentRef) return;
    busy = true;
    const controls = [...dialog.querySelectorAll("input, button")];
    controls.forEach((element) => element.disabled = true);
    try {
      const action = change.bookmarks ? "book-bookmarks" : "media-progress";
      const response = await fetch("/api/study", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, id, version: book.version, ...change }) });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 409) book = await loadBook();
        throw new Error(result.error || "Could not save reading progress.");
      }
      book.version++;
      if (change.bookmarks) {
        book.bookmarks = change.bookmarks;
        get("markLabel").value = "";
        try { localStorage.setItem("arch90:bookmarks-updated", JSON.stringify([id, Date.now()])); } catch {}
      } else {
        book.lastPage = change.page;
        resumePage = change.page;
      }
      status.textContent = change.bookmarks ? "Bookmarks saved." : "Reading position saved.";
    } catch (cause) {
      status.textContent = cause.message;
    } finally {
      showMarks();
      controls.forEach((element) => element.disabled = false);
      busy = false;
    }
  }

  try {
    await app.initializedPromise;
    if (!id) throw new Error("Choose a book from the E-book library.");
    book = await loadBook();
    resumePage = book.lastPage;
    try {
      const previous = Number(localStorage.getItem(positionKey));
      if (Number.isSafeInteger(previous) && previous > 0) resumePage = previous;
    } catch { /* Use the saved workspace position when local storage is unavailable. */ }
    file = new URL(book.fileUrl, location.origin);
    if (file.origin !== location.origin) throw new Error("This book has no local PDF attached.");
    app.eventBus.on("documentinit", () => {
      const isBook = app.url === file.href;
      documentRef = isBook ? app.pdfDocument : null;
      progress.disabled = !isBook;
      error.hidden = true;
      if (isBook) {
        document.title = book.title;
        remember(app.page);
      }
    });
    app.eventBus.on("pagechanging", ({ pageNumber }) => remember(pageNumber));
    app.eventBus.on("documenterror", ({ message }) => {
      error.textContent = message || "This PDF could not be opened.";
      error.hidden = false;
    });
    progress.onclick = () => {
      if (app.pdfDocument !== documentRef) return;
      showMarks();
      const resume = get("resumeReading");
      const destination = Math.min(resumePage, app.pagesCount);
      resume.hidden = !destination || destination === app.page;
      resume.textContent = "Return to page " + destination;
      resume.onclick = () => { app.page = destination; dialog.close(); };
      status.textContent = "";
      dialog.showModal();
    };
    get("savePosition").onclick = () => save({ page: app.page });
    get("addMark").onsubmit = (event) => {
      event.preventDefault();
      const label = get("markLabel").value.trim();
      if (label) void save({ bookmarks: [...book.bookmarks, { label, page: app.page }] });
    };
    app.initialBookmark ||= "page=" + (resumePage || 1) + "&zoom=page-width";
    await app.open({ url: file.href });
  } catch (cause) {
    error.textContent = cause.message || "Could not open this PDF.";
    error.hidden = false;
  }
}, { once: true });
