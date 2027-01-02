/* Slop Translate: an on-device language model as the translator, for browsers without a built-in one (or a pair it
 * lacks). The suite's AI kit (shared/ai: WebLLM on WebGPU) does the work: the kit loads on first need, the model is
 * downloaded only after a click and the shared download notice (its size, hosts and licence), into the browser's cache,
 * so it works offline from then on. A model already loaded in another tab (Slop AI) is used from there. Classic script:
 * SlopTranslate.model.
 *   gpu()                     Promise<{ ok, reason }>  can this browser run a model (WebGPU)
 *   choices()                 Promise<[{ id, name, sizeMB, licence }]>  the multilingual models the site offers, best first
 *   chosen() / choose(id)     the model picked in the panel (remembered on this device)
 *   status(id)                Promise<'ready' | 'partial' | 'none'>  on this device already, half, or not at all
 *   ready()                   { name, remote } of the model that would translate now, or null
 *   load(id, { onProgress(0..1, text), signal })   Promise<bool>  false when the notice was declined
 *   engine()                  { id, kind: 'model', batch, translate(texts, { from, to, signal }) } or null */
(function (g) {
  'use strict';
  const T = (g.SlopTranslate = g.SlopTranslate || {});
  const KEY = 'slop-translate.model';
  const BEST = ['Qwen2.5-1.5B-Instruct-q4f16_1-MLC', 'Qwen2.5-3B-Instruct-q4f16_1-MLC', 'gemma-2-2b-it-q4f16_1-MLC', 'Llama-3.2-3B-Instruct-q4f16_1-MLC', 'Qwen2.5-7B-Instruct-q4f16_1-MLC'];   // i18n-ignore: model ids
  const here = (document.currentScript && document.currentScript.src) || location.href;
  let kitP = null, local = null;
  const K = () => g.SlopAIKit;

  /** The AI kit: shared/ai/slopai.js (which brings the engines and the bridge to other tabs), then the catalog, WebLLM
   * and the model picker's download notice. Loaded once, on first need. */
  function kit() {
    return (kitP = kitP || new Promise((res, rej) => {
      if (g.SlopAI) { res(); return; }
      const s = document.createElement('script');
      s.src = new URL('../../../shared/ai/slopai.js', here).href;
      s.onload = () => res(); s.onerror = () => { kitP = null; rej(new Error('kit')); };
      document.head.append(s);
    }).then(() => g.SlopAI.loaded).then(() => K().load(['makers', 'catalog', 'webllm', 'picker'])));
  }
  const gpu = () => kit().then(() => K().picker.gpu()).catch(() => ({ ok: false, reason: 'error' }));
  async function choices() {
    await kit();
    const list = K().catalog.list;
    return BEST.map((id) => list.find((m) => m.id === id)).filter(Boolean)
      .map((m) => ({ id: m.id, name: m.name, sizeMB: m.sizeMB, licence: m.license ? m.license.short || m.license.name : '' }));
  }
  function chosen() { try { return localStorage.getItem(KEY) || BEST[0]; } catch (e) { return BEST[0]; } }
  function choose(id) { try { localStorage.setItem(KEY, id); } catch (e) { /* this visit only */ } }
  async function status(id) {
    await kit();
    try { return (await K().models.status(id)).state; } catch (e) { return 'none'; }
  }
  /** The model in another tab of the site (Slop AI): its engine, when this page has none of its own. */
  function remote() {
    if (local && local.loaded) return null;
    return g.SlopAI && g.SlopAI.ready && typeof g.SlopAI.engine === 'function' ? g.SlopAI.engine() : null;
  }
  function ready() {
    if (local && local.loaded) { const i = local.info(); const m = K().catalog.byId(i.id); return { name: m ? m.name : i.name, remote: false }; }
    const r = remote(), mi = r && g.SlopAI.model;
    return r ? { name: (mi && mi.name) || '', remote: true } : null;
  }
  async function load(id, { onProgress = null, signal = null } = {}) {
    await kit();
    const m = K().catalog.byId(id);
    if (!m) throw new Error('unknown-model');
    const st = await status(m.id);
    if (st !== 'ready' && !(await K().picker.consent(m, { partial: st === 'partial' }))) return false;
    const eng = new (K().WebLLMEngine)();
    await eng.load(m, (p) => { if (onProgress) onProgress(p.progress || 0, p.text || ''); }, { signal });
    if (local && local !== eng) local.unload().catch(() => {});
    local = eng;
    choose(m.id);
    if (g.SlopAI && g.SlopAI.use) g.SlopAI.use(eng);   // other tabs of the site can use it too (shared/ai/bridge.js)
    return true;
  }

  const name = (code) => (T.langs ? T.langs.name(code, 'en') : code);
  async function ask(eng, msgs, chars, signal) {
    const done = await eng.chat(msgs, { stream: false, temperature: 0.1, max_tokens: Math.min(3000, 80 + Math.ceil(chars * 1.8)), signal });
    return (done && done.text) || '';
  }
  function engine() {
    const eng = local && local.loaded ? local : remote();
    if (!eng) return null;
    const P = T.prompt;
    return {
      id: 'model:' + ((eng.info && eng.info().id) || 'remote'), kind: 'model', batch: 6,
      translate: async (texts, o = {}) => {
        const from = o.from ? name(o.from) : '', to = name(o.to);
        const chars = texts.reduce((a, s) => a + s.length, 0);
        if (texts.length > 1) {
          const got = P.read(await ask(eng, P.messages(texts, from, to), chars, o.signal), texts.length);
          if (got) return got;
        }
        const out = [];   // one at a time: the numbers did not add up, or a single line
        for (const s of texts) {
          if (o.signal && o.signal.aborted) break;
          out.push(P.clean(await ask(eng, P.messages([s], from, to), s.length, o.signal), s));
        }
        return out;
      },
    };
  }
  T.model = { gpu, choices, chosen, choose, status, ready, load, engine, kit, BEST };
})(window);
