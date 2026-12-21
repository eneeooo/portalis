/*
 * Portalis | Tab strip for staff pages (admin.html, officer.html)
 *
 * initPanelTabs(panes) wires every .admin-tab button to its pane and returns
 * showPane(name). Each tab button names its pane in data-pane, and the pane's
 * id is "pane-<name>". The selected tab is kept in the URL hash, and the left
 * and right arrow keys move between tabs.
 *
 * Needs: the markup of admin.html or officer.html (.admin-tabs, #tab-*, #pane-*).
 */

function initPanelTabs(panes) {
  function showPane(name) {
    if (!panes.includes(name)) name = panes[0];
    panes.forEach(p => {
      const on = p === name;
      document.getElementById("pane-" + p).hidden = !on;
      const tab = document.getElementById("tab-" + p);
      tab.classList.toggle("on", on);
      tab.setAttribute("aria-selected", on ? "true" : "false");
      tab.tabIndex = on ? 0 : -1;
    });
    try { history.replaceState(null, "", "#" + name); } catch (_) { /* file:// or sandboxed */ }
  }
  document.querySelectorAll(".admin-tab").forEach(tab => { tab.onclick = () => showPane(tab.dataset.pane); });
  document.querySelector(".admin-tabs").addEventListener("keydown", event => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    const current = panes.findIndex(p => document.getElementById("tab-" + p).classList.contains("on"));
    const next = (current + (event.key === "ArrowRight" ? 1 : panes.length - 1)) % panes.length;
    showPane(panes[next]);
    document.getElementById("tab-" + panes[next]).focus();
  });
  return showPane;
}
