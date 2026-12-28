// 친구와 1:1 연결만 담당한다. 게임 규칙은 모른다.
// 방 만든 사람과 참가자의 기기가 직접 연결되고(WebRTC), 서로를 찾을 때만 PeerJS 공개 서버를 쓴다.
(function () {
  'use strict';
  const PREFIX = 'stickman-battle-';
  const RETRY_MS = 3000;
  const MAX_TRIES = 8;
  const LINK_TRIES = 4; // 초대 링크: 방장이 메신저에서 돌아올 때까지 조금 기다린다.
  const SILENCE_MS = 45000; // 이 시간 동안 아무 신호가 없으면 끊긴 것으로 본다.

  function loadPeerJs() {
    if (window.Peer) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
      script.integrity = 'sha384-nlUQ8ZqCbvStErob+biJNzSgltf6urV3VGqhfIfzhmg9RXmpeRm76ELw0pYnKlTR';
      script.crossOrigin = 'anonymous';
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
  }

  // 방 번호: 0000 ~ 9999
  const newCode = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, '0');

  // code가 없으면 방을 만들고, 있으면 그 방에 참가한다.
  function connect({ code, patient, onRoom, onConnected, onMessage, onEnd }) {
    const isHost = !code;
    let roomCode = code || newCode();
    let peer, conn, timer, retryTimer, closed = false, tries = 0, lastSeen = 0, lastTick = 0;

    const end = (reason) => {
      if (closed) return;
      close();
      onEnd(reason);
    };
    function close() {
      closed = true;
      clearInterval(timer);
      clearTimeout(retryTimer);
      document.removeEventListener('visibilitychange', wake);
      if (conn) conn.close();
      if (peer) peer.destroy();
    }
    // 휴대폰에서 메신저로 링크를 보내고 돌아오면 서버 연결이 끊겨 있을 수 있다.
    function wake() {
      if (!closed && !document.hidden && peer && peer.disconnected && !peer.destroyed) peer.reconnect();
    }

    function use(connection) {
      conn = connection;
      clearTimeout(retryTimer);
      lastSeen = lastTick = Date.now();
      conn.on('data', (data) => {
        if (closed) return;
        lastSeen = Date.now();
        if (data && typeof data === 'object' && data.type !== 'ping') onMessage(data);
      });
      conn.on('close', () => end('친구와의 연결이 끊어졌어요.'));
      timer = setInterval(() => {
        const now = Date.now();
        if (now - lastTick > 10000) lastSeen = now; // 내 기기가 잠들었다 깨어난 경우
        lastTick = now;
        if (now - lastSeen > SILENCE_MS) return end('친구의 응답이 없어서 연결을 끊었어요.');
        if (conn.open) conn.send({ type: 'ping' });
      }, 4000);
      onConnected();
    }

    function join() {
      if (closed || conn) return;
      if (++tries > MAX_TRIES) return end('방을 찾지 못했어요. 방 번호를 다시 확인해 주세요.');
      if (peer.disconnected && !peer.destroyed) peer.reconnect();
      const attempt = peer.connect(PREFIX + roomCode, { reliable: true });
      const retry = (ms) => {
        clearTimeout(retryTimer);
        retryTimer = setTimeout(() => {
          if (closed || conn) return;
          if (attempt) attempt.close();
          join();
        }, ms);
      };
      join.retrySoon = () => retry(RETRY_MS);
      if (attempt) attempt.on('open', () => (closed || conn ? attempt.close() : use(attempt)));
      retry(12000);
    }

    function open() {
      const self = peer = isHost ? new Peer(PREFIX + roomCode) : new Peer();
      let opened = false;
      self.on('open', () => {
        if (opened || closed || self !== peer) return;
        opened = true;
        if (isHost) onRoom(roomCode);
        else join();
      });
      self.on('connection', (connection) => connection.on('open', () => {
        if (closed || conn || !isHost) connection.close(); // 두 명까지만
        else use(connection);
      }));
      self.on('disconnected', () => { if (!conn && self === peer) setTimeout(wake, 1000); });
      self.on('error', (error) => {
        if (closed || conn || self !== peer) return;
        if (error.type === 'peer-unavailable') {
          if (tries >= (patient ? LINK_TRIES : 1)) return end('없는 방이에요. 방장이 나갔거나 번호가 달라요.');
          return join.retrySoon();
        }
        if (error.type === 'unavailable-id' && !opened && ++tries < MAX_TRIES) {
          // 다른 사람이 쓰고 있는 방 번호면 새 번호로 다시 만든다.
          roomCode = newCode();
          open();
          self.destroy();
          return;
        }
        console.warn(error);
        if (error.type === 'browser-incompatible') end('이 브라우저는 온라인 대전을 지원하지 않아요.');
        else if (!opened) end('온라인 서버에 연결하지 못했어요. 잠시 후 다시 해주세요.');
      });
    }

    loadPeerJs().then(() => {
      if (closed) return;
      document.addEventListener('visibilitychange', wake);
      open();
    }).catch((error) => {
      console.error(error);
      end('온라인 기능을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.');
    });

    return { close, send: (data) => { if (conn && conn.open) conn.send(data); } };
  }

  window.Online = { connect };
})();
