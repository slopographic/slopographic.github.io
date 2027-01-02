// Slop Notes video cards: the card is Markdown written into the note, so its link words come from the caller (blocks.js
// passes the user's language), and a card without a title is named after the provider alone.
// Covers: notes/js/video.js
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { videoCard, videoInfo } = await import('../../notes/js/video.js');
const SV = { open: (p) => 'Öppna på ' + p, openFile: 'Öppna videon', thumb: 'Miniatyrbild', file: 'Videofil' };

test('a YouTube card uses the words it is given', () => {
  const md = videoCard('https://youtu.be/dQw4w9WgXcQ', 'Demo', SV);
  assert.equal(md, '> [!VIDEO] Demo\n> [Öppna på YouTube](https://www.youtube.com/watch?v=dQw4w9WgXcQ) · ' +
    '[Miniatyrbild](https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg)');
});

test('a video file with no title is named by the file word, not "Video file video"', () => {
  assert.equal(videoCard('https://example.com/clip.mp4', '', SV), '> [!VIDEO] Videofil\n> [Öppna videon](https://example.com/clip.mp4)');
  assert.equal(videoCard('https://example.com/clip.mp4'), '> [!VIDEO] Video file\n> [Open the video](https://example.com/clip.mp4)');
  assert.equal(videoCard('https://vimeo.com/42'), '> [!VIDEO] Vimeo\n> [Open on Vimeo](https://vimeo.com/42)');
});

test('brackets in a translated word cannot break the link, and a non-video link gives no card', () => {
  assert.equal(videoCard('https://vimeo.com/42', '', { open: (p) => '[' + p + ']' }), '> [!VIDEO] Vimeo\n> [Vimeo](https://vimeo.com/42)');
  assert.equal(videoCard('https://example.com/page'), null);
  assert.equal(videoInfo('ftp://example.com/a.mp4'), null);
});
