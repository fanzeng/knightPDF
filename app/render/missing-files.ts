async function renderMissingFilesPrompt() {
  const list = document.querySelector<HTMLUListElement>("#missing-files-list");
  const keepButton = document.querySelector<HTMLButtonElement>("#keep-files");
  const removeButton =
    document.querySelector<HTMLButtonElement>("#remove-files");
  const filterInput = document.querySelector<HTMLInputElement>("#file-filter");
  const selectAllButton =
    document.querySelector<HTMLButtonElement>("#select-all");
  const selectMatchingButton =
    document.querySelector<HTMLButtonElement>("#select-matching");
  const deselectMatchingButton =
    document.querySelector<HTMLButtonElement>("#deselect-matching");
  if (
    !list ||
    !keepButton ||
    !removeButton ||
    !filterInput ||
    !selectAllButton ||
    !selectMatchingButton ||
    !deselectMatchingButton
  ) {
    throw new Error("Missing required elements in the missing-files prompt");
  }

  const filenames = await window.api.GetMissingFiles();
  const entries: {
    filename: string;
    item: HTMLLIElement;
    checkbox: HTMLInputElement;
  }[] = [];
  const updateRemoveButton = () => {
    removeButton.disabled = !entries.some((entry) => entry.checkbox.checked);
  };
  const matchesFilter = (filename: string) =>
    filename
      .toLocaleLowerCase()
      .includes(filterInput.value.trim().toLocaleLowerCase());

  for (const filename of filenames) {
    const item = document.createElement("li");
    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.addEventListener("change", updateRemoveButton);
    const path = document.createElement("span");
    path.textContent = filename;
    label.append(checkbox, path);
    item.append(label);
    list.append(item);
    entries.push({ filename, item, checkbox });
  }

  filterInput.addEventListener("input", () => {
    for (const entry of entries) {
      entry.item.hidden = !matchesFilter(entry.filename);
    }
  });
  selectAllButton.addEventListener("click", () => {
    for (const entry of entries) {
      entry.checkbox.checked = true;
    }
    updateRemoveButton();
  });
  selectMatchingButton.addEventListener("click", () => {
    for (const entry of entries) {
      if (matchesFilter(entry.filename)) {
        entry.checkbox.checked = true;
      }
    }
    updateRemoveButton();
  });
  deselectMatchingButton.addEventListener("click", () => {
    for (const entry of entries) {
      if (matchesFilter(entry.filename)) {
        entry.checkbox.checked = false;
      }
    }
    updateRemoveButton();
  });

  keepButton.addEventListener("click", () => {
    void window.api.ResolveMissingFiles([]);
  });
  removeButton.addEventListener("click", () => {
    const selectedFiles = entries
      .filter((entry) => entry.checkbox.checked)
      .map((entry) => entry.filename);
    void window.api.ResolveMissingFiles(selectedFiles);
  });
}

void renderMissingFilesPrompt();
