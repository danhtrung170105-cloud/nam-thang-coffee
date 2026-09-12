/**
 * Nhạc nền quán: "Coffee Lounge" của PeriTune.
 * Nguồn: Wikimedia Commons, giấy phép CC BY 3.0.
 * Phát từ nguồn gốc để không lưu một bản sao âm thanh vào dự án.
 */

const TRACK_URL = 'https://commons.wikimedia.org/wiki/Special:Redirect/file/%E3%80%90%E7%84%A1%E6%96%99%E3%83%95%E3%83%AA%E3%83%BCBGM%E3%80%91%E3%81%BB%E3%81%AE%E3%81%BC%E3%81%AE%E3%83%9C%E3%82%B5%E3%83%8E%E3%83%90%E3%80%8CCoffee_Lounge%E3%80%8D.opus';
const PLAYER_KEY = '__namThangAmbientPlayer__';
const LEGACY_TRACK = '609562 migfus20 background-music.ogg';

let audio = null;
let playing = false;

// Xóa hoàn toàn trình phát cũ khi website được cập nhật, nhất là bản nhạc
// Migfus20 trước đó. Nhờ vậy không còn âm thanh cũ chạy ngầm/chồng lớp.
if (typeof window !== 'undefined') {
  const previousPlayer = window[PLAYER_KEY];
  if (previousPlayer && previousPlayer !== audio) {
    previousPlayer.pause?.();
    previousPlayer.currentTime = 0;
    previousPlayer.removeAttribute?.('src');
    previousPlayer.load?.();
  }
  document.querySelectorAll(`audio[src*="${LEGACY_TRACK}"]`).forEach((player) => {
    player.pause();
    player.currentTime = 0;
    player.remove();
  });
  window[PLAYER_KEY] = null;
}

function getPlayer() {
  if (audio) return audio;
  audio = new Audio(TRACK_URL);
  audio.dataset.namThangAmbient = 'true';
  audio.loop = true;
  audio.preload = 'none';
  audio.volume = 0.16;
  if (typeof window !== 'undefined') window[PLAYER_KEY] = audio;
  audio.addEventListener('pause', () => { playing = false; });
  audio.addEventListener('playing', () => { playing = true; });
  return audio;
}

export function isAmbientPlaying() {
  return playing;
}

export function stopAmbientSound() {
  if (!audio) return false;
  audio.pause();
  audio.currentTime = 0;
  playing = false;
  return false;
}

export async function toggleAmbientSound() {
  const player = getPlayer();
  if (playing) {
    player.pause();
    return false;
  }
  try {
    await player.play();
    playing = true;
    return true;
  } catch {
    // Trình duyệt chỉ cho phát khi có thao tác bấm của khách.
    playing = false;
    return false;
  }
}

export const ambientTrackCredit = '“Coffee Lounge” · PeriTune · CC BY 3.0';
