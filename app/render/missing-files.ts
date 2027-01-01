async function renderMissingFilesPrompt() {
  const list = document.querySelector<HTMLUListElement>("#missing-files-list");
  const keepButton = document.querySelector<HTMLButtonElement>("#keep-files");
  const removeButton =
    document.querySelector<HTMLButtonElement>("#remove-files");
  if (!list || !keepButton || !removeButton) {
    throw new Error("Missing required elements in the missing-files prompt");
  }

  const filenames = await window.api.GetMissingFiles();
  const checkboxes: HTMLInputElement[] = [];
  for (const filename of filenames) {
    const item = document.createElement("li");
    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.addEventListener("change", () => {
      removeButton.disabled = !checkboxes.some((entry) => entry.checked);
    });
    const path = document.createElement("span");
    path.textContent = filename;
    label.append(checkbox, path);
    item.append(label);
    list.append(item);
    checkboxes.push(checkbox);
  }

  keepButton.addEventListener("click", () => {
    void window.api.ResolveMissingFiles([]);
  });
  removeButton.addEventListener("click", () => {
    const selectedFiles = filenames.filter(
      (_filename, index) => checkboxes[index].checked,
    );
    void window.api.ResolveMissingFiles(selectedFiles);
  });
}

void renderMissingFilesPrompt();
