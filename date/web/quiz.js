(async () => {
  const root = document.getElementById('quiz'), box = document.getElementById('box'), code = root.dataset.code, ans = {};
  const el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };
  const call = async (u, b) => { const r = await fetch('/api' + u, b ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) } : {}); const j = await r.json(); if (!r.ok) throw Error(j.error); return j; };
  const fail = e => box.replaceChildren(el('p', { className: 'err', textContent: e.message }), el('a', { className: 'btn', href: '/quiz', textContent: 'Make your own quiz' }));
  const share = async (url, text) => { try { if (navigator.share) return await navigator.share({ text, url }); await navigator.clipboard.writeText(url); return 'copied'; } catch {} };
  let cfg; try { cfg = await call('/config'); if (code) { const z = await call('/quiz/' + code); root.querySelector('h1').textContent = z.name + ' wants to compare answers with you'; } } catch (e) { return fail(e); }
  const ask = i => {
    if (i === cfg.quiz.length) return finish();
    const x = cfg.quiz[i], f = el('fieldset', {}, el('legend', { textContent: x.q }));
    x.a.forEach((a, n) => f.append(el('button', { className: 'opt', type: 'button', textContent: a, onclick: () => { ans[x.id] = n; ask(i + 1); box.querySelector('button,input')?.focus({ preventScroll: true }); } })));
    box.replaceChildren(el('p', { textContent: `Question ${i + 1} of ${cfg.quiz.length}` }), f, ...(i ? [el('button', { className: 'btn line small', type: 'button', textContent: 'Back', onclick: () => ask(i - 1) })] : []));
  };
  const finish = async () => {
    try { localStorage.answers = JSON.stringify(ans); } catch {}
    if (code) try {
      const r = await call('/quiz/' + code, { answers: ans }), t = el('table', {}, el('tr', {}, el('th', { textContent: 'Question' }), el('th', { textContent: r.name }), el('th', { textContent: 'You' })));
      r.rows.forEach(x => t.append(el('tr', {}, el('td', { textContent: x.q }), el('td', { textContent: x.them, className: x.same ? 'same' : '' }), el('td', { textContent: x.you, className: x.same ? 'same' : '' }))));
      return box.replaceChildren(el('p', { className: 'big', textContent: r.pct + '%' }), el('p', { className: 'lead', textContent: `alike. You and ${r.name} gave the same answer ${r.rows.filter(x => x.same).length} times out of ${r.rows.length}.` }), t, el('p', { style: 'margin-top:1.5rem', textContent: 'It is eight questions, not fate. But it is a good reason to talk.' }), el('a', { className: 'btn', href: '/quiz?src=quiz', textContent: 'Make your own quiz' }), ' ', el('a', { className: 'btn line', href: '/app#/join', textContent: 'Meet someone new' }));
    } catch (e) { return fail(e); }
    const name = el('input', { id: 'nm', maxLength: 24, autocomplete: 'given-name' }), msg = el('p', { className: 'err' });
    const form = el('form', {}, el('label', { htmlFor: 'nm', textContent: 'Your first name, so they know who sent it' }), name, el('button', { className: 'btn', textContent: 'Make my link' }), msg);
    form.onsubmit = async e => { e.preventDefault(); try {
      const { code: c } = await call('/quiz', { name: name.value, answers: ans }), url = location.origin + '/quiz/' + c, b = el('button', { className: 'btn', type: 'button', textContent: 'Send the link', onclick: async () => { if (await share(url, 'Eight questions. Let us see how alike our answers are.') === 'copied') b.textContent = 'Link copied'; } });
      box.replaceChildren(el('h2', { textContent: 'Your link is ready' }), el('p', { textContent: url, style: 'overflow-wrap:anywhere' }), b, ' ', el('a', { className: 'btn line', href: '/app#/join', textContent: 'Use my answers to meet someone' }));
    } catch (x) { msg.textContent = x.message; } };
    box.replaceChildren(form);
  };
  ask(0);
})();
