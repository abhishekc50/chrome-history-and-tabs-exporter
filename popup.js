document.getElementById("exportBtn").addEventListener("click", async () => {
  const btn = document.getElementById("exportBtn");
  const status = document.getElementById("status");
  const days = parseInt(document.getElementById("days").value, 10);

  if (isNaN(days) || days < 1) {
    status.textContent = "Please enter a valid number of days.";
    return;
  }

  btn.disabled = true;
  status.textContent = "Fetching history…";

  const startTime = Date.now() - days * 24 * 60 * 60 * 1000;

  try {
    const BATCH_SIZE = 10000;
    const allItems = [];
    const seenIds = new Set();
    let endTime = Date.now();

    while (true) {
      const batch = await chrome.history.search({
        text: "",
        startTime,
        endTime,
        maxResults: BATCH_SIZE,
      });

      let newItems = 0;
      for (const item of batch) {
        if (!seenIds.has(item.id)) {
          seenIds.add(item.id);
          allItems.push(item);
          newItems++;
        }
      }

      status.textContent = `Fetching… ${allItems.length} entries so far`;

      // If we got fewer than a full batch, we've reached the beginning
      if (batch.length < BATCH_SIZE) break;

      // Move endTime back to just before the oldest item in this batch
      const oldest = Math.min(...batch.map((i) => i.lastVisitTime));
      endTime = oldest - 1;

      if (endTime <= startTime) break;
    }

    const items = allItems;

    if (items.length === 0) {
      status.textContent = "No history found for that period.";
      btn.disabled = false;
      return;
    }

    const csvRows = [["Title", "URL", "Visit Count", "Last Visit Time"]];

    for (const item of items) {
      const lastVisit = item.lastVisitTime
        ? new Date(item.lastVisitTime).toISOString()
        : "";
      csvRows.push([
        csvEscape(item.title || ""),
        csvEscape(item.url || ""),
        item.visitCount ?? 0,
        lastVisit,
      ]);
    }

    const csvContent = csvRows.map((row) => row.join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = `chrome-history-${formatDate(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    status.textContent = `Exported ${items.length} entries.`;
  } catch (err) {
    status.textContent = `Error: ${err.message}`;
  } finally {
    btn.disabled = false;
  }
});

document.getElementById("exportTabsBtn").addEventListener("click", async () => {
  const btn = document.getElementById("exportTabsBtn");
  const status = document.getElementById("tabsStatus");

  btn.disabled = true;
  status.textContent = "Fetching tabs…";

  try {
    const tabs = await chrome.tabs.query({});

    // Label each window by its first tab's title
    const windowLabels = {};
    for (const tab of tabs) {
      if (tab.index === 0) {
        windowLabels[tab.windowId] = tab.title || tab.url || `Window ${tab.windowId}`;
      }
    }

    const windowIds = [...new Set(tabs.map((t) => t.windowId))];

    const csvRows = [["Window", "Tab #", "Title", "URL", "Last Accessed"]];
    for (const tab of tabs) {
      const lastAccessed = tab.lastAccessed
        ? new Date(tab.lastAccessed).toISOString()
        : "";
      csvRows.push([
        csvEscape(windowLabels[tab.windowId] || `Window ${tab.windowId}`),
        tab.index + 1,
        csvEscape(tab.title || ""),
        csvEscape(tab.url || ""),
        lastAccessed,
      ]);
    }

    const csvContent = csvRows.map((row) => row.join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = `chrome-tabs-${formatDate(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    status.textContent = `Exported ${tabs.length} tabs across ${windowIds.length} windows.`;
  } catch (err) {
    status.textContent = `Error: ${err.message}`;
  } finally {
    btn.disabled = false;
  }
});

function csvEscape(value) {
  const str = String(value);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatDate(date) {
  return date.toISOString().slice(0, 10);
}
