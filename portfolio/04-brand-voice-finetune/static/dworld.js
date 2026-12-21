/* Dworld shared shell: header, footer and small helpers for the live apps.
   Each page sets <body data-app="RAG Assistant" data-repo="02-rag-knowledge-assistant">. */
(() => {
  const b = document.body;
  const repo = 'https://github.com/prince123456/workflows_n8n/tree/main/portfolio/' + (b.dataset.repo || '');
  const top = document.createElement('header');
  top.className = 'top';
  top.innerHTML = `<div class="wrap">
    <a class="brand" href="https://portfolio.dworld.store"><span class="mk">D</span><span><b>DWORLD</b><small>${b.dataset.app || 'PORTFOLIO'}</small></span></a>
    <nav><span class="live hide-sm">Live</span>
      <a class="hide-sm" href="https://portfolio.dworld.store">All projects</a>
      <a href="${repo}" target="_blank" rel="noopener">Code</a>
      <a class="btn sm primary" href="https://ai.dworld.store/#contact">Start a project</a></nav></div>`;
  b.prepend(top);
  const foot = document.createElement('footer');
  foot.className = 'foot';
  foot.innerHTML = `<div class="wrap"><span>© ${new Date().getFullYear()} Dworld Technology · Built with AI, engineered by people.</span>
    <span><a href="https://ai.dworld.store">ai.dworld.store</a> · <a href="mailto:info@dworld.store">info@dworld.store</a> ·
    <a href="https://www.linkedin.com/company/dworld93/" target="_blank" rel="noopener">LinkedIn</a></span></div>`;
  b.append(foot);
})();

window.$ = s => document.querySelector(s);
window.$$ = s => [...document.querySelectorAll(s)];
window.esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
window.api = async (path, opts = {}) => {
  const o = {...opts, headers: {...(opts.body && !(opts.body instanceof FormData) ? {'content-type': 'application/json'} : {}), ...(opts.headers || {})}};
  if (o.body && typeof o.body !== 'string' && !(o.body instanceof FormData)) o.body = JSON.stringify(o.body);
  const r = await fetch(path, o);
  const ct = r.headers.get('content-type') || '';
  const data = ct.includes('json') ? await r.json() : await r.text();
  if (!r.ok) {
    const d = data && data.detail;
    throw new Error(Array.isArray(d) ? d.map(x => (x.msg || '').replace('Value error, ', '')).join('. ') : (d || r.statusText));
  }
  return data;
};
window.toast = (msg, ms = 2600) => {
  const t = document.createElement('div'); t.className = 'toast fade'; t.textContent = msg;
  document.body.append(t); setTimeout(() => t.remove(), ms);
};
window.busy = (btn, on, label) => {
  if (on) { btn.dataset.l = btn.innerHTML; btn.disabled = true; btn.innerHTML = `<span class="spinner"></span>${label || 'Working…'}`; }
  else { btn.disabled = false; btn.innerHTML = btn.dataset.l; }
};
