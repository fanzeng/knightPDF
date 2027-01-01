import type { TabGroup, Tab } from "electron-tabs";
import type { OpenedFile } from "./settings";
import { setupTab, focusTab, saveDocumentState } from "./private";

async function openFile(
  files: string | string[] | FileList,
  closedFileHistory: string[],

  tabGroup: TabGroup,
  tabFilePath: Map<Tab, string>,
  tabCssKey: Map<Tab, string>,

  appContainerElement: HTMLElement,
  splashElement: HTMLElement,
  headerElement: HTMLElement,
  brightnessSliderElement: HTMLElement,
  grayscaleSliderElement: HTMLElement,
  invertSliderElement: HTMLElement,
  sepiaSliderElement: HTMLElement,
  extraBrightnessSliderElement: HTMLElement,
  hueSliderElement: HTMLElement,
  DisplayThumbs: boolean,
  PreferOutline: boolean,

  page: number | number[] | null = null,
  debug = false,
  zoomLevel: string | string[] | null = null,
) {
  const tabs = tabGroup?.getTabs();
  const openedFilesToPersist: OpenedFile[] = [];
  if (!tabs || tabs.length === 0) {
    console.debug("No tabs yet, creating new tab");
  }

  if (typeof files === "string") {
    // wrap in array
    // biome-ignore lint: ensure files is an array to use a for loop
    files = [files];
  }
  const filesToOpen: (string | File)[] = [];
  for (let i = 0; i < files.length; i++) {
    filesToOpen.push(files[i]);
  }
  const resolvedFiles = await Promise.all(
    filesToOpen.map(async (file) => {
      const path = typeof file === "string" ? file : file.path;
      const [resolved_file, title] = await Promise.all([
        window.api.ResolvePath(path),
        window.api.getFileName(path),
      ]);
      return { resolved_file, title };
    }),
  );
  const tabsByPath = new Map<string, Tab>();
  tabGroup?.eachTab((tab) => {
    const filename = tabFilePath.get(tab);
    if (filename) {
      tabsByPath.set(filename, tab);
    }
  });
  let tabToActivate: Tab | undefined;

  for (const [i, { resolved_file, title }] of resolvedFiles.entries()) {
    const existingTab = tabsByPath.get(resolved_file);
    if (existingTab) {
      tabToActivate = existingTab;
      continue;
    }
    let pageArg = "";
    const pageNumber = Array.isArray(page)
      ? page[i] ?? 0
      : typeof page === "number"
        ? page
        : 0;
    const pageToRestore = Array.isArray(page) ? page[i] : i === 0 ? page : null;
    if (typeof pageToRestore === "number" && pageToRestore > 0) {
      pageArg = `page=${pageToRestore}`;
    } else {
      console.log("Cannot open to last visited pages:", resolved_file);
      pageArg = "";
    }

    const zoomToRestore = Array.isArray(zoomLevel)
      ? zoomLevel[i]
      : i === 0
        ? zoomLevel
        : null;
    if (zoomToRestore) {
      pageArg = `${pageArg ? `${pageArg}&` : ""}zoom=${encodeURIComponent(zoomToRestore)}`;
    }

    if (DisplayThumbs) {
      const pageMode = PreferOutline ? "outline" : "thumbs";
      if (pageArg) {
        pageArg = `${pageArg}&pagemode=${pageMode}`;
      } else {
        pageArg = `pagemode=${pageMode}`;
      }
    }

    openedFilesToPersist.push({
      filename: resolved_file,
      pageNumber,
      ...(zoomToRestore ? { zoomLevel: zoomToRestore } : {}),
    });
    const viewerSource = pageArg
      ? `libs/pdfjs/web/viewer.html?file=${encodeURIComponent(
          resolved_file,
        )}#${pageArg}`
      : `libs/pdfjs/web/viewer.html?file=${encodeURIComponent(resolved_file)}`;
    const viewerUrl = new URL(viewerSource, window.location.href).href;
    const entry = {
      title: `\u202A${title}\u202A`,
      active: false,
      src: "about:blank",
      ready: (tab: Tab) => {
        console.info("tab loaded");
        tabFilePath.set(tab, resolved_file);
        tab.element.classList.add("document-tab");
        headerElement.style.visibility = "visible";
        appContainerElement.style.display = "block";
        splashElement.style.display = "none";
        window.api.togglePrinting(true);
        let guestReady = false;
        let viewerLoadRequested = false;
        let viewerLoadStarted = false;
        let setupRegistered = false;
        const loadViewer = () => {
          if (!guestReady || !viewerLoadRequested || viewerLoadStarted) {
            return;
          }
          viewerLoadStarted = true;
          if (!setupRegistered) {
            setupRegistered = true;
            setupTab(tab, tabCssKey, resolved_file, viewerUrl, debug);
          }
          void (tab.webview as webviewTag)
            .loadURL(viewerUrl)
            .catch((error: unknown) => {
              viewerLoadStarted = false;
              console.error(
                `Unable to load PDF viewer for ${resolved_file}`,
                error,
              );
            });
        };
        tab.once("webview-dom-ready", () => {
          guestReady = true;
          loadViewer();
        });
        tab.on("active", () => {
          viewerLoadRequested = true;
          loadViewer();
          focusTab(tab);
        });
        tab.on("inactive", () => {
          if (!viewerLoadStarted) {
            viewerLoadRequested = false;
          }
        });
      },
    };
    const tab = tabGroup?.addTab(entry);
    const webview = tab?.webview as webviewTag;
    if (tab) {
      tabsByPath.set(resolved_file, tab);
      tabToActivate = tab;
      tabFilePath.set(tab, resolved_file);
      tab.element.addEventListener("contextmenu", (event: MouseEvent) => {
        event.preventDefault();
        event.stopPropagation();
        window.api.showTabMenu(tab.id, resolved_file);
      });
      webview.addEventListener("will-navigate", (e) => {
        const event = e as EventNav;
        const url = event.url;
        if (url !== webview.getURL()) {
          event.preventDefault();
          webview.stop();
          if (url.split("/")[0].indexOf("http") > -1) {
            window.api.openExternel(url);
          }
        }
      });
      tab?.on("close", async () => {
        console.debug("tab closed");
        const tabFile = tabFilePath.get(tab);
        if (tabFile) {
          closedFileHistory.push(tabFile);
          const state = await saveDocumentState(
            tab.webview as webviewTag,
            tabFile,
            false,
          );
          await window.api.CloseTab({
            filename: tabFile,
            pageNumber: state?.pageNumber ?? 0,
            zoomLevel: state?.zoomLevel,
          });
        }
        tabFilePath.delete(tab);
        tabGroup?.tabs.length;
        if (tabGroup?.getTabs().length === 0) {
          headerElement.style.visibility = "hidden";
          splashElement.style.display = "flex";
          appContainerElement.style.display = "none";
          window.api.togglePrinting(false);
        }
      });
    }
  }
  tabToActivate?.activate();
  if (openedFilesToPersist.length > 0) {
    const currentFiles = await window.api.GetOpenedFiles();
    const filesByPath = new Map(
      currentFiles.map((file) => [
        typeof file === "string" ? file : file.filename,
        typeof file === "string" ? { filename: file, pageNumber: 0 } : file,
      ]),
    );
    for (const file of openedFilesToPersist) {
      if (!filesByPath.has(file.filename)) {
        filesByPath.set(file.filename, file);
      }
    }
    await window.api.SetOpenedFiles([...filesByPath.values()]);
  }
  return true;
}

export { openFile };
