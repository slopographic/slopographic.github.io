/* Slop Wheel: the winner pop. A SlopUI dialog (so Escape, the focus trap and the focus coming back work as in every app)
 * with the name large, the wheel's title above it, and three buttons: Remove <name> (or Put back, when the panel's
 * "Remove the winner after each spin" already took it off), Spin again, and Done (the main button: Enter). The box pops in
 * and confetti falls for a moment, except with "reduce motion" set in the system, where it simply appears.
 *   WH.winner.show(entry, { removed, title }), WH.winner.confetti() */
(function (g) {
  'use strict';
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  let open = null;

  function confetti() {
    if (g.WH.wheel.reduced()) return;
    const c = el('canvas', 'wh-confetti');
    c.setAttribute('aria-hidden', 'true');
    const dpr = Math.min(2, g.devicePixelRatio || 1), W = g.innerWidth, H = g.innerHeight;
    c.width = W * dpr; c.height = H * dpr;
    document.body.append(c);
    const ctx = c.getContext('2d'), tk = g.WH.draw.tokens(), pal = g.SlopWheel.palette.palette(tk.accent, tk.dark, 8).map((x) => x.fill);
    const R = Math.random;   // looks only: the result was drawn with the secure generator
    const bits = Array.from({ length: 140 }, (_, i) => ({ x: W / 2 + (R() - 0.5) * W * 0.3, y: H * 0.35, vx: (R() - 0.5) * 11, vy: -4 - R() * 9,
      s: 5 + R() * 6, a: R() * 6.3, va: (R() - 0.5) * 0.4, c: pal[i % pal.length] }));
    const t0 = performance.now();
    const step = (now) => {
      const age = now - t0;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      ctx.globalAlpha = Math.max(0, Math.min(1, (1800 - age) / 500));
      for (const b of bits) {
        b.vy += 0.32; b.vx *= 0.99; b.x += b.vx; b.y += b.vy; b.a += b.va;
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a); ctx.fillStyle = b.c; ctx.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); ctx.restore();
      }
      if (age < 1800) g.requestAnimationFrame(step); else c.remove();
    };
    g.requestAnimationFrame(step);
  }
  function show(e, o = {}) {
    if (open) open.close(false);
    const body = el('div', 'wh-win-body');
    if (o.title) body.append(el('p', 'wh-win-title', o.title));
    body.append(el('p', 'wh-win-name', e.label));
    const n = g.WH.state.parsed().entries.length;
    body.append(el('p', 'wh-win-note', o.removed ? t('wheel.win.taken_off', { n }) : e.weight !== 1 ? t('wheel.win.weight', { w: g.SlopI18n ? g.SlopI18n.num(e.weight) : e.weight }) : ''));
    const W = g.WH.wheel;
    const buttons = [
      o.removed ? { label: t('wheel.win.put_back'), act: () => { g.WH.undoLast(); } }
        : { label: t('wheel.win.remove', { name: e.label.length > 24 ? e.label.slice(0, 23) + '…' : e.label }), act: () => { W.removeWinner(e); } },
      { label: t('wheel.win.again'), act: () => { setTimeout(() => W.spin(), 60); } },
      { label: t('wheel.win.done'), primary: true },
    ];
    open = g.SlopUI.dialog({ title: t('wheel.win.title'), body, buttons, cls: 'wh-win' + (W.reduced() ? ' wh-still' : ''), onClose: () => { open = null; } });
    confetti();
    return open;
  }
  g.WH = g.WH || {};
  g.WH.winner = { show, confetti, isOpen: () => !!open, close: () => open && open.close(false) };
})(window);
