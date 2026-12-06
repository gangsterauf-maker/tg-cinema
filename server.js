const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

const rooms = {};

io.on('connection', (socket) => {
  socket.on('join_room', (roomId) => {
    socket.join(roomId);
    socket.roomId = roomId;

    if (!rooms[roomId]) {
      rooms[roomId] = { url: '', isPlaying: false, time: 0, updatedAt: Date.now() };
    }

    const state = rooms[roomId];
    const currentTime = state.isPlaying
      ? state.time + (Date.now() - state.updatedAt) / 1000
      : state.time;

    socket.emit('sync_state', { ...state, time: currentTime });
  });

  socket.on('change_video', (url) => {
    const r = socket.roomId;
    if (!r) return;
    rooms[r] = { url, isPlaying: false, time: 0, updatedAt: Date.now() };
    socket.to(r).emit('change_video', url);
  });

  socket.on('play', (time) => {
    const r = socket.roomId;
    if (!r || !rooms[r]) return;
    rooms[r].isPlaying = true;
    rooms[r].time = time;
    rooms[r].updatedAt = Date.now();
    socket.to(r).emit('play', time);
  });

  socket.on('pause', (time) => {
    const r = socket.roomId;
    if (!r || !rooms[r]) return;
    rooms[r].isPlaying = false;
    rooms[r].time = time;
    rooms[r].updatedAt = Date.now();
    socket.to(r).emit('pause', time);
  });

  socket.on('seek', (time) => {
    const r = socket.roomId;
    if (!r || !rooms[r]) return;
    rooms[r].time = time;
    rooms[r].updatedAt = Date.now();
    socket.to(r).emit('seek', time);
  });

  socket.on('reaction', (emoji) => {
    const r = socket.roomId;
    if (!r) return;
    io.to(r).emit('reaction', emoji);
  });

  socket.on('chat_msg', (data) => {
    const r = socket.roomId;
    if (!r || !data || !data.text) return;
    io.to(r).emit('chat_msg', {
      sender: String(data.sender || 'Гость').slice(0, 30),
      text: String(data.text).slice(0, 500)
    });
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
