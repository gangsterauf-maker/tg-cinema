const slash = String.fromCharCode(47);
const ytHost = ['www', 'youtube', 'com'].join('.');
const tmeHost = ['t', 'me'].join('.');
const BOT_USERNAME = 'my_kino_room27_bot';
const APP_SHORT_NAME = 'watch';

const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
if (tg) {
  tg.ready();
  tg.expand();
}

const userObj = tg && tg.initDataUnsafe && tg.initDataUnsafe.user;
const myName = userObj ? userObj.first_name : 'Я';

const socket = io();
const roomId = (tg && tg.initDataUnsafe && tg.initDataUnsafe.start_param) || Math.random().toString(36).substring(2, 8);
document.getElementById('room-label').textContent = roomId;

const html5Player = document.getElementById('html5-player');
const ytFrame = document.getElementById('yt-frame');
const placeholder = document.getElementById('placeholder');
let mode = null;
let isRemote = false;
let lastYtTime = 0;

function lockRemote() {
  isRemote = true;
  setTimeout(function() { isRemote = false; }, 600);
}

function extractYouTubeId(url) {
  const pattern = new RegExp('(?:youtu\\.be' + slash + '|youtube\\.com' + slash + '(?:watch\\?v=|embed' + slash + '|shorts' + slash + '|live' + slash + '))([a-zA-Z0-9_-]{11})');
  const match = url.match(pattern);
  return match ? match[1] : null;
}

function ytCmd(func, args) {
  if (ytFrame.contentWindow) {
    ytFrame.contentWindow.postMessage(JSON.stringify({ event: 'command', func: func, args: args || [] }), '*');
  }
}

function loadVideo(url, startTime, autoPlay) {
  if (!url) return;
  placeholder.style.display = 'none';
  const ytId = extractYouTubeId(url);

  if (ytId) {
    mode = 'yt';
    lastYtTime = startTime || 0;
    html5Player.pause();
    html5Player.style.display = 'none';
    ytFrame.style.display = 'block';
    const embedUrl = 'https:' + slash + slash + ytHost + slash + 'embed' + slash + ytId +
      '?enablejsapi=1&playsinline=1&rel=0&start=' + Math.floor(startTime || 0) +
      (autoPlay ? '&autoplay=1' : '');
    ytFrame.src = embedUrl;
    ytFrame.onload = function() {
      ytFrame.contentWindow.postMessage(JSON.stringify({ event: 'listening' }), '*');
    };
  } else {
    mode = 'mp4';
    ytFrame.src = '';
    ytFrame.style.display = 'none';
    html5Player.style.display = 'block';
    lockRemote();
    html5Player.src = url;
    html5Player.currentTime = startTime || 0;
    if (autoPlay) html5Player.play().catch(function() {});
  }
}

window.addEventListener('message', function(e) {
  if (mode !== 'yt' || isRemote) return;
  try {
    const data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
    if (data && data.event === 'infoDelivery' && data.info) {
      const t = data.info.currentTime;
      if (typeof t === 'number') {
        if (Math.abs(t - lastYtTime) > 2.5) socket.emit('seek', t);
        lastYtTime = t;
      }
      if (data.info.playerState === 1) socket.emit('play', lastYtTime);
      if (data.info.playerState === 2) socket.emit('pause', lastYtTime);
    }
  } catch (err) {}
});

html5Player.addEventListener('play', function() { if (!isRemote) socket.emit('play', html5Player.currentTime); });
html5Player.addEventListener('pause', function() { if (!isRemote) socket.emit('pause', html5Player.currentTime); });
html5Player.addEventListener('seeked', function() { if (!isRemote) socket.emit('seek', html5Player.currentTime); });

document.getElementById('load-btn').addEventListener('click', function() {
  const url = document.getElementById('video-url').value.trim();
  if (!url) return;
  loadVideo(url, 0, true);
  socket.emit('change_video', url);
});

document.getElementById('invite-btn').addEventListener('click', function() {
  const base = 'https:' + slash + slash + tmeHost + slash;
  const inviteLink = base + BOT_USERNAME + slash + APP_SHORT_NAME + '?startapp=' + roomId;
  const shareUrl = base + 'share' + slash + 'url?url=' + encodeURIComponent(inviteLink) + '&text=' + encodeURIComponent('Заходи смотреть фильм вместе!');
  if (tg && tg.openTelegramLink) {
    tg.openTelegramLink(shareUrl);
  } else {
    window.open(shareUrl, '_blank');
  }
});

function bindReact(id, emoji) {
  document.getElementById(id).addEventListener('click', function() {
    socket.emit('reaction', emoji);
  });
}
bindReact('r-pop', '🍿');
bindReact('r-joy', '😂');
bindReact('r-scr', '😱');
bindReact('r-hrt', '❤️');
bindReact('r-cry', '😭');

function showReaction(emoji) {
  const el = document.createElement('div');
  el.className = 'floating-emoji';
  el.textContent = emoji;
  el.style.left = (20 + Math.random() * 60) + '%';
  document.body.appendChild(el);
  setTimeout(function() { el.remove(); }, 2000);
}

const chatBox = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');
const chatEmpty = document.getElementById('chat-empty');

function sendChatMessage() {
  const text = chatInput.value.trim();
  if (!text) return;
  socket.emit('chat_msg', { sender: myName, text: text });
  chatInput.value = '';
}

document.getElementById('chat-send').addEventListener('click', sendChatMessage);
chatInput.addEventListener('keydown', function(e) {
  if (e.key === 'Enter') sendChatMessage();
});

socket.on('chat_msg', function(data) {
  if (chatEmpty && chatEmpty.parentNode) chatEmpty.remove();
  const wrap = document.createElement('div');
  wrap.className = 'msg' + (data.sender === myName ? ' mine' : '');
  const author = document.createElement('div');
  author.className = 'msg-author';
  author.textContent = data.sender;
  const body = document.createElement('div');
  body.textContent = data.text;
  wrap.appendChild(author);
  wrap.appendChild(body);
  chatBox.appendChild(wrap);
  chatBox.scrollTop = chatBox.scrollHeight;
});

socket.emit('join_room', roomId);

socket.on('sync_state', function(state) {
  if (state.url) {
    document.getElementById('video-url').value = state.url;
    loadVideo(state.url, state.time, state.isPlaying);
  }
});

socket.on('change_video', function(url) {
  document.getElementById('video-url').value = url;
  loadVideo(url, 0, true);
});

socket.on('play', function(time) {
  lockRemote();
  if (mode === 'mp4') {
    if (Math.abs(html5Player.currentTime - time) > 1.5) html5Player.currentTime = time;
    html5Player.play().catch(function() {});
  } else if (mode === 'yt') {
    lastYtTime = time;
    ytCmd('seekTo', [time, true]);
    ytCmd('playVideo');
  }
});

socket.on('pause', function(time) {
  lockRemote();
  if (mode === 'mp4') {
    html5Player.currentTime = time;
    html5Player.pause();
  } else if (mode === 'yt') {
    lastYtTime = time;
    ytCmd('seekTo', [time, true]);
    ytCmd('pauseVideo');
  }
});

socket.on('seek', function(time) {
  lockRemote();
  if (mode === 'mp4') html5Player.currentTime = time;
  if (mode === 'yt') {
    lastYtTime = time;
    ytCmd('seekTo', [time, true]);
  }
});

socket.on('reaction', showReaction);
      
