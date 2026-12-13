// Staging only: stands in for net.js in the "duo" view. The host frame and the guest frame talk through a
// BroadcastChannel (same tab, same origin, nothing leaves the browser). Video feeds are drawn placeholders.
const CH = 'dd-duo';

function fakeFeed(label, board) {
  const c = document.createElement('canvas');
  c.width = 640; c.height = 360;
  const g = c.getContext('2d');
  const draw = () => {
    const bg = g.createLinearGradient(0, 0, 640, 400);
    bg.addColorStop(0, '#120c1f'); bg.addColorStop(1, '#060409');
    g.fillStyle = bg; g.fillRect(0, 0, 640, 400);
    if (board) {
      const R = [150, 132, 98, 84, 24, 10], col = ['#141414', '#2a1d47', '#141414', '#2a1d47', '#3b2a63', '#7c3aed'];
      R.forEach((r, i) => { g.beginPath(); g.arc(320, 180, r, 0, Math.PI * 2); g.fillStyle = col[i]; g.fill(); });
    } else {
      g.fillStyle = '#2a1d47'; g.beginPath(); g.arc(320, 150, 56, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(320, 340, 120, 110, 0, Math.PI, 0); g.fill();
    }
    g.fillStyle = '#ef4444'; g.beginPath(); g.arc(320 + (board ? 0 : 0), 24, 6 + (Date.now() / 500 % 2 < 1 ? 1 : 0), 0, Math.PI * 2); g.fill();
  };
  draw(); setInterval(draw, 500);
  return c.captureStream(4);
}

export async function startComputer({ slot, onVideo, onData, onConn }) {
  const bc = new BroadcastChannel(CH);
  const other = slot === 'A' ? 'Vincent' : 'Theo_gtch75';
  const me = slot === 'A' ? 'Theo_gtch75' : 'Vincent';
  let connected = false;
  const up = (ok) => { if (connected !== ok) { connected = ok; onConn(ok); } };
  bc.onmessage = (e) => {
    const m = e.data;
    if (!m || m.from === slot) return;
    if (m.k === 'hi') { bc.postMessage({ from: slot, k: 'ack' }); up(true); }
    else if (m.k === 'ack') up(true);
    else if (m.k === 'bye') up(false);
    else if (m.k === 'data' && connected) onData(m.msg);
    else if (m.k === 'phone') onVideo('oppBoard', fakeFeed(other + ' · board', true));
  };
  addEventListener('pagehide', () => bc.postMessage({ from: slot, k: 'bye' }));
  setTimeout(() => {
    onVideo('myFace', fakeFeed(me + ' · webcam', false));
    onVideo('oppFace', fakeFeed(other + ' · webcam', false));
    bc.postMessage({ from: slot, k: 'hi' });
  }, 50);
  return {
    send: (msg) => { if (connected) bc.postMessage({ from: slot, k: 'data', msg }); },
    get connected() { return connected; },
    kick: () => {},
    // Staging: pretend this player's phone just scanned the QR.
    simPhone: () => { onVideo('myBoard', fakeFeed(me + ' · board', true)); bc.postMessage({ from: slot, k: 'phone' }); },
  };
}
