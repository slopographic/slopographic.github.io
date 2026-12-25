/* Slop Press — Edit ▸ Find/Change… (Mod+F): a dialog that stays open beside the layout (not modal). Find Next and Find
   Previous select the match in its story and show its frame (on its page, or on its master page when master pages are
   searched); Change replaces the selected match and goes on; Change All replaces every match as one undo step and
   says how many. Options: match case, whole word, regular expression, this story or the whole document, and master
   pages. The searching is core/find.js. Exposes PR.ui.findChange(). */
(function () {
  'use strict';
  var PR = window.PR, U = PR.util, t = U.t, h = U.h, S = PR.state, H = PR.history, M = PR.model, F = PR.find;
  var UI = PR.ui = PR.ui || {};
  var SU = function () { return window.SlopUI; };
  var open = null;

  function check(label) { var c = h('input', { type: 'checkbox' }); return { el: h('label', { class: 'pr-check' }, c, label), input: c }; }

  /** The first frame of story sid that shows offset o (or its first frame when the text is overset). */
  function frameAt(sid, o) {
    var at = PR.nav && PR.nav.locate(sid, o);
    if (at) return at.fr;
    var frames = M.storyFrames(S.doc, sid);
    return frames[0] || null;
  }
  /** Shows match m: its page (or master), then the match selected as text in its frame. */
  function show(m) {
    var fr = frameAt(m.story, m.a);
    if (!fr) return;
    if (m.master) {
      if (!S.editMaster || S.editMaster.id !== m.master.id || S.editMaster.side !== m.master.side) UI.editMaster(m.master.id, m.master.side);
    } else {
      var pi = PR.engine.pageOf(S.doc, fr);
      if (pi >= 0 && (S.editMaster || pi !== S.page)) PR.goPage(pi);
    }
    PR.textEdit.enter(fr, m.b, m.a);
    PR.textEdit.reveal();
  }
  /** The selected text, as a match of the current search, or null. */
  function current(list) {
    var x = S.text;
    if (!x || x.caret === x.anchor) return -1;
    var a = Math.min(x.caret, x.anchor), b = Math.max(x.caret, x.anchor);
    for (var i = 0; i < list.length; i++) if (list[i].story === x.story && list[i].a === a && list[i].b === b) return i;
    return -1;
  }
  /** The index of the next (dir 1) or previous (-1) match from the caret. */
  function step(list, dir) {
    var i = current(list);
    if (i >= 0) return (i + dir + list.length) % list.length;
    var x = S.text, order = list.map(function (m) { return m.story; }), si = x ? order.indexOf(x.story) : -1;
    if (si < 0) return dir > 0 ? 0 : list.length - 1;
    var o = x ? Math.min(x.caret, x.anchor) : 0;
    for (var k = 0; k < list.length; k++) {
      var j = dir > 0 ? k : list.length - 1 - k, m = list[j];
      if (m.story !== x.story) continue;
      if (dir > 0 ? m.a >= o : m.a < o) return j;
    }
    return dir > 0 ? 0 : list.length - 1;
  }

  UI.findChange = function () {
    if (open) { open.focus(); return open; }
    var what = h('input', { class: 'sui-input', type: 'text', 'aria-label': t('press.find.find') });
    var rep = h('input', { class: 'sui-input', type: 'text', 'aria-label': t('press.find.change_to') });
    var cs = check(t('press.find.match_case')), ww = check(t('press.find.whole_word')), rx = check(t('press.find.regex')), ms = check(t('press.find.masters'));
    var scope = SU().select([['doc', t('press.find.scope_doc')], ['story', t('press.find.scope_story')]], S.text ? 'story' : 'doc');
    var status = h('p', { class: 'pr-find-status', 'aria-live': 'polite' });
    if (S.text) { var r = PR.textEdit.range(), st = PR.textEdit.story(); if (st && r[1] > r[0] && r[1] - r[0] < 80) what.value = st.text.slice(r[0], r[1]); }
    var story0 = S.text ? S.text.story : (PR.selected()[0] || {}).story;
    function opts() {
      return { matchCase: cs.input.checked, wholeWord: ww.input.checked, regex: rx.input.checked, masters: ms.input.checked, story: scope.value === 'story' ? (S.text ? S.text.story : story0) : null };
    }
    function matches() { return F.all(S.doc, what.value, opts()); }
    function say(key, vars) { status.textContent = t(key, vars); }
    function find(dir) {
      if (rx.input.checked && what.value && !F.regex(what.value, opts())) { say('press.find.bad_regex'); return false; }
      var list = matches();
      if (!list.length) { say('press.find.none'); return false; }
      var i = step(list, dir);
      show(list[i]);
      say('press.find.n_of', { i: i + 1, n: list.length });
      what.focus();
      return false;
    }
    function change() {
      var list = matches(), i = current(list);
      if (i < 0) return find(1);
      var end = F.replaceOne(S.doc, list[i], what.value, rep.value, opts());
      H.commit(t('press.edit.undo_replace'));
      PR.textEdit.setCaret(end);
      return find(1);
    }
    function changeAll() {
      var n = F.replaceAll(S.doc, what.value, rep.value, opts());
      if (n) H.commit(t('press.edit.undo_replace_all'));
      say(n ? 'press.find.changed' : 'press.find.none', { n: n });
      return false;
    }
    var body = h('div', { class: 'pr-find' }, SU().field(t('press.find.find'), what), SU().field(t('press.find.change_to'), rep),
      SU().field(t('press.find.search'), scope), h('div', { class: 'pr-cols' }, cs.el, ww.el, rx.el, ms.el), status);
    var dlg = SU().dialog({ title: t('press.find.title'), body: body, modal: false, cls: 'pr-find-dlg', onClose: function () { open = null; },
      buttons: [{ label: t('press.find.change_all'), act: changeAll }, { label: t('press.find.change'), act: change },
        { label: t('press.find.previous'), act: function () { return find(-1); } }, { label: t('press.find.next'), primary: true, act: function () { return find(1); } }] });
    open = { dlg: dlg, focus: function () { what.focus(); what.select(); }, find: find, change: change, changeAll: changeAll, what: what, rep: rep,
      opts: { matchCase: cs.input, wholeWord: ww.input, regex: rx.input, masters: ms.input, scope: scope } };
    return open;
  };

  PR.actions.register([
    { id: 'edit.find', title: 'press.cmd.edit_find', group: 'menu.edit', keys: ['Mod+F'], keywords: ['find', 'replace', 'search', 'change'], when: function () { return !!S.doc; }, run: function () { UI.findChange(); } }
  ]);
})();
