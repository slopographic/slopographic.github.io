/* PhotoSlop: its own non-pixel layer data in PSDs, as an extra layer block 'SLmd' (UTF-8 JSON).
 * Photoshop skips blocks it does not know; PhotoSlop reads them back, so type stays editable and
 * layer styles, fill/adjustment/shape layers and colour labels survive a save and reopen.
 * The pixels written for each layer are its own (styles are not baked); the merged image shows the full result. */
'use strict';

function psdWriteMeta(W, L) {
  const m = layerMeta(L); delete m.clip; // clipping lives in the standard record
  if (!Object.keys(m).length) return;
  const bytes = new TextEncoder().encode(JSON.stringify(m));
  W.ascii('8BIM'); W.ascii('SLmd');
  const end = W.lenMark();
  W.bytes(bytes);
  end(4);
}
function psdReadMeta(R, end) {
  try { return JSON.parse(new TextDecoder().decode(R.bytes(end - R.p)).replace(/\0+$/, '')); } catch (e) { return null; }
}

/* What a Photoshop file has that PhotoSlop drops or flattens on open: the extra layer blocks it does not read, by kind.
 * PhotoSlop writes none of them, so they only come from other programs. */
const PSD_LOST_KEYS = { lfx2: 'effects', lrFX: 'effects', lmfx: 'effects', TySh: 'text', tySh: 'text', PlLd: 'smart', SoLd: 'smart', SoLE: 'smart',
  levl: 'adjust', curv: 'adjust', brit: 'adjust', blnc: 'adjust', hue2: 'adjust', 'hue ': 'adjust', selc: 'adjust', mixr: 'adjust', grdm: 'adjust',
  phfl: 'adjust', expA: 'adjust', vibA: 'adjust', thrs: 'adjust', nvrt: 'adjust', post: 'adjust', blwh: 'adjust', clrL: 'adjust' };
/** A group's record: its blend mode (other than pass through), its mask and its opacity are lost when it is flattened. */
function psdGroupLost(r) { return (r.secBlend && r.secBlend !== 'pass') || !!r.mask || r.opacity < 1; }
/** The lost kinds as words for the open toast, in the reader's order. */
function psdLostText(kinds) { return SlopI18n.list(kinds.map((k) => tr('photoslop.io.lost_' + k))); }
