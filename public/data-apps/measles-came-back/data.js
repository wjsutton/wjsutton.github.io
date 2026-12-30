// Stands in for the Tableau library: getData("<name>") gives a promise of the rows of data/<name>.json,
// which scripts/data-apps/measles-came-back.py writes as { columns: [...], rows: [[...], ...] }.
(() => {
  'use strict';
  const ROWS = { cells: 4743 };

  async function load(name) {
    if (!(name in ROWS)) throw new Error('there is no such data file');
    const res = await fetch(`data/${name}.json`);
    if (!res.ok) throw new Error(`the data file did not load (HTTP ${res.status})`);
    const { columns, rows } = await res.json();
    if (rows.length !== ROWS[name]) throw new Error(`${rows.length} rows came back, but it expects ${ROWS[name]}`);
    return rows.map((row) => Object.fromEntries(columns.map((column, i) => [column, row[i]])));
  }

  function showError(message) {
    document.documentElement.dataset.appState = 'error';
    console.error(message);
    let box = document.getElementById('data-layer-error');
    if (!box) {
      box = document.createElement('div');
      box.id = 'data-layer-error';
      box.setAttribute('role', 'alert');
      box.style.cssText = 'position:fixed;inset:0 0 auto;z-index:2147483647;padding:12px 16px;background:#fff;color:#8b0000;border-bottom:3px solid;font:16px/1.5 sans-serif';
      box.textContent = "This app can't show its data.";
      document.body.prepend(box);
    }
    if (!box.textContent.includes(message)) box.append(document.createElement('br'), message);
  }

  window.getData = async (name) => {
    try {
      return await load(name);
    } catch (err) {
      const message = `Query "${name}": ${String(err?.message ?? err).replace(/\.$/, '')}.`;
      showError(message);
      throw new Error(message);
    }
  };

  // The source links go to sites that refuse to load inside a frame, so open them in a new tab.
  document.addEventListener('click', (event) => {
    const link = event.target.closest?.('a[href^="http"]');
    if (link) Object.assign(link, { target: '_blank', rel: 'noopener' });
  }, true);
})();
