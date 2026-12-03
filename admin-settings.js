(function enhanceAdminCleanUI() {
  // 1. Show only the newest generated code right below the generator
  const codesList = document.getElementById("adminCodesList");
  const latestBox = document.getElementById("latestGeneratedCodeBox");
  const latestText = document.getElementById("latestGeneratedCodeText");
  const copyBtn = document.getElementById("copyLatestCodeBtn");

  if (copyBtn && latestText) {
    copyBtn.addEventListener("click", () => {
      const code = latestText.textContent.trim();
      if (!code) return;
      navigator.clipboard?.writeText(code);
      copyBtn.textContent = "Copied!";
      setTimeout(() => (copyBtn.textContent = "Copy"), 1500);
    });
  }

  if (codesList && latestBox && latestText) {
    const syncLatestCode = () => {
      const items = codesList.children;
      if (!items || items.length === 0) {
        latestBox.classList.add("hidden");
        return;
      }
      // Pick the first or last rendered code entry (newest)
      const newestItem = items[0];
      const codeMatch =
        newestItem.querySelector("strong, code, .code-text")?.textContent?.trim() ||
        newestItem.textContent.trim().split(/\s+/)[0];
      if (codeMatch) {
        latestText.textContent = codeMatch;
        latestBox.classList.remove("hidden");
      }
    };
    new MutationObserver(syncLatestCode).observe(codesList, { childList: true, subtree: true });
  }

  // 2. Clean Registered Users: Name only -> Click to toggle 4 buttons (Revoke, Reset, Block, Delete)
  const usersList = document.getElementById("adminUsersList");
  if (usersList) {
    let formatting = false;
    const formatUserRows = () => {
      if (formatting) return;
      formatting = true;
      Array.from(usersList.children).forEach(row => {
        if (row.dataset.cleanFormatted === "1") return;

        // Extract user name (fallback to email before @ if name missing)
        const rawStrong = row.querySelector("strong")?.textContent?.trim();
        const rawText = row.textContent.trim().split("\n")[0].trim();
        const displayName = rawStrong || rawText || "User";

        // Grab existing buttons if admin-settings.js rendered them, so clicks still call original logic
        const origButtons = Array.from(row.querySelectorAll("button"));
        const findOrigBtn = keyword =>
          origButtons.find(b => b.textContent.toLowerCase().includes(keyword));

        const acc = document.createElement("div");
        acc.className = "user-acc-item";
        acc.dataset.cleanFormatted = "1";

        acc.innerHTML = `
          <button type="button" class="user-acc-header">
            <span>${displayName}</span>
            <span class="user-acc-chevron">▼</span>
          </button>
          <div class="user-acc-actions">
            <button type="button" class="u-act-btn u-btn-revoke" data-act="revoke">Revoke</button>
            <button type="button" class="u-act-btn u-btn-reset" data-act="reset">Reset</button>
            <button type="button" class="u-act-btn u-btn-block" data-act="block">Block</button>
            <button type="button" class="u-act-btn u-btn-delete" data-act="delete">Delete</button>
          </div>
        `;

        // Toggle open/close on user name click
        acc.querySelector(".user-acc-header").addEventListener("click", () => {
          const isOpen = acc.classList.contains("open");
          usersList.querySelectorAll(".user-acc-item.open").forEach(el => el.classList.remove("open"));
          if (!isOpen) acc.classList.add("open");
        });

        // Wire 4 buttons to original handlers or custom admin action dispatcher
        acc.querySelectorAll(".u-act-btn").forEach(btn => {
          btn.addEventListener("click", e => {
            e.stopPropagation();
            const act = btn.dataset.act;
            const orig = findOrigBtn(act);
            if (orig) {
              orig.click();
            } else if (typeof window.handleAdminUserAction === "function") {
              window.handleAdminUserAction(act, displayName, row.dataset);
            }
          });
        });

        // Keep original hidden buttons inside so their DOM references stay intact
        const hiddenHolder = document.createElement("div");
        hiddenHolder.style.display = "none";
        origButtons.forEach(b => hiddenHolder.appendChild(b));
        acc.appendChild(hiddenHolder);

        row.replaceWith(acc);
      });
      formatting = false;
    };

    new MutationObserver(formatUserRows).observe(usersList, { childList: true });
    formatUserRows();
  }
})();
