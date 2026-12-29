'use strict';
// 비밀번호 창. locked 폴더의 banner.bin(배너 영상), face.bin(양형우 사진), friends.bin(다른 친구들 사진)은 같은 비밀번호로 암호화해서, 비밀번호가 없으면 파일을 받아도 열 수 없다.
// 파일 모양: 'SSB1' + 소금 16바이트 + iv 12바이트 + 암호문(AES-GCM). 열쇠는 PBKDF2로 만든다.
const Gate = (() => {
  const $ = (id) => document.getElementById(id);
  const ROUNDS = 600000;
  const toText = (bytes) => btoa(String.fromCharCode(...bytes));
  const toBytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  const clean = (password) => password.normalize('NFC').replace(/\s+/g, '').toLowerCase();

  async function makeKey(password, salt) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(clean(password)), 'PBKDF2', false, ['deriveBits']);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS }, base, 256));
  }
  // 열리면 내용, 비밀번호가 틀리면 null
  async function unlock(file, raw) {
    try {
      const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
      return await crypto.subtle.decrypt({ name: 'AES-GCM', iv: file.subarray(20, 32) }, key, file.subarray(32));
    } catch { return null; }
  }
  async function load(name) {
    if (!location.protocol.startsWith('http') || !globalThis.crypto?.subtle) return null;
    try {
      const r = await fetch(name, { cache: 'no-cache', signal: AbortSignal.timeout(20000) });
      if (!r.ok) return null;
      const file = new Uint8Array(await r.arrayBuffer());
      return new TextDecoder().decode(file.subarray(0, 4)) === 'SSB1' ? file : null;
    } catch { return null; }
  }

  const address = (content, type) => URL.createObjectURL(new Blob([content], { type }));
  // 사진은 영상과 같은 소금을 써서 같은 열쇠로 열린다. 사진 파일이 없으면 null
  async function openFace(raw) {
    const file = await load('locked/face.bin');
    const face = file && await unlock(file, raw);
    return face && address(face, 'image/jpeg');
  }
  // 친구들 사진 묶음: { 이름: jpeg(base64), '이름 배너': webp(base64) }. 이름마다 주소로 바꿔서 돌려준다.
  async function openFriends(raw) {
    const file = await load('locked/friends.bin');
    const pack = file && await unlock(file, raw);
    if (!pack) return null;
    const photos = JSON.parse(new TextDecoder().decode(pack));
    return Object.fromEntries(Object.entries(photos).map(([name, jpeg]) => [name, address(toBytes(jpeg), name.endsWith(' 배너') ? 'image/webp' : 'image/jpeg')]));
  }
  const opened = (film, raw) => ({ film: address(film, 'video/mp4'), face: openFace(raw), friends: openFriends(raw) });

  async function open() {
    const file = await load('locked/banner.bin');
    if (!file) return null; // 잠긴 영상이 없으면 캐릭터 배너로 그냥 시작한다
    const salt = file.subarray(4, 20), id = toText(salt);
    try {
      // 이 기기에서 한 번 열었으면 다시 묻지 않는다. 비밀번호를 바꾸면 소금이 달라져서 다시 묻는다.
      const saved = JSON.parse(localStorage.getItem('gate'));
      const raw = saved && saved.id === id && toBytes(saved.key);
      const film = raw && await unlock(file, raw);
      if (film) return opened(film, raw);
    } catch { /* 저장이 막힌 브라우저 */ }

    $('home').inert = true;
    $('gate').hidden = false;
    $('gateInput').focus({ preventScroll: true });
    return new Promise((resolve) => {
      $('gateForm').onsubmit = async (event) => {
        event.preventDefault();
        if (!clean($('gateInput').value)) return;
        $('gateButton').disabled = true;
        $('gateNote').textContent = '확인하는 중…';
        const raw = await makeKey($('gateInput').value, salt);
        const film = await unlock(file, raw);
        $('gateButton').disabled = false;
        if (!film) {
          $('gateNote').textContent = '비밀번호가 달라요. 다시 입력해 주세요.';
          $('gateInput').select();
          return;
        }
        try { localStorage.setItem('gate', JSON.stringify({ id, key: toText(raw) })); } catch { /* 저장이 막힌 브라우저 */ }
        $('gateInput').value = '';
        $('gate').hidden = true;
        $('home').inert = false;
        resolve(opened(film, raw));
      };
    });
  }
  return { ready: open() };
})();
