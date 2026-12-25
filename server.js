const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: true },
  transports: ['websocket', 'polling']
});

const rooms = new Map();
const PORT = process.env.PORT || 3000;

app.use(express.static(__dirname));
app.get('/health', (_req, res) =>
  res.json({ ok: true, service: 'monza-karting-multiplayer', rooms: rooms.size })
);
app.get('/', (_req, res) =>
  res.sendFile(path.join(__dirname, 'game.html'))
);

const makeCode = () => {
  let c;
  do {
    c = String(Math.floor(1000 + Math.random() * 9000));
  } while (rooms.has(c));
  return c;
};

const cleanName = s =>
  String(s || 'Пилот').replace(/[<>\\]/g, '').trim().slice(0, 16) || 'Пилот';

function snapshot(room) {
  return [...room.players.values()].map(p => ({
    id: p.id,
    name: p.name,
    host: p.id === room.hostId,
    ready: true
  }));
}

function roomInfo(room) {
  return { code: room.code, status: room.status, hostId: room.hostId };
}

function publish(room) {
  io.to(room.code).emit('room:update', {
    room: roomInfo(room),
    players: snapshot(room)
  });
}

io.on('connection', socket => {
  socket.on('room:create', (data = {}) => {
    if (socket.data.room) leave(socket);

    const code = makeCode();
    const room = {
      code,
      hostId: socket.id,
      status: 'lobby',
      players: new Map(),
      states: new Map(),
      startedAt: 0
    };

    room.players.set(socket.id, {
      id: socket.id,
      name: cleanName(data.name)
    });

    rooms.set(code, room);
    socket.join(code);
    socket.data.room = code;

    socket.emit('room:created', {
      room: roomInfo(room),
      players: snapshot(room),
      playerId: socket.id
    });
  });

  socket.on('room:join', (data = {}) => {
    const code = String(data.code || '').replace(/\D/g, '').slice(0, 4);
    const room = rooms.get(code);

    if (!room)
      return socket.emit('room:error', { message: 'Комната с таким кодом не найдена' });

    if (room.status !== 'lobby')
      return socket.emit('room:error', { message: 'Гонка уже началась' });

    if (room.players.size >= 4)
      return socket.emit('room:error', { message: 'В комнате уже 4 пилота' });

    if (socket.data.room) leave(socket);

    room.players.set(socket.id, {
      id: socket.id,
      name: cleanName(data.name)
    });

    socket.join(code);
    socket.data.room = code;

    socket.emit('room:joined', {
      room: roomInfo(room),
      players: snapshot(room),
      playerId: socket.id,
      host: socket.id === room.hostId
    });

    publish(room);
  });

  socket.on('race:request-start', () => {
    const room = rooms.get(socket.data.room);
    if (!room || room.hostId !== socket.id) return;

    if (room.players.size < 2)
      return socket.emit('room:error', { message: 'Нужно минимум два пилота' });

    room.status = 'racing';
    room.startedAt = Date.now() + 3500;
    room.states.clear();

    io.to(room.code).emit('race:start', {
      startAt: room.startedAt,
      players: snapshot(room)
    });

    publish(room);
  });

  socket.on('player:state', (state = {}) => {
    const room = rooms.get(socket.data.room);
    if (!room || room.status !== 'racing' || !room.players.has(socket.id)) return;

    const n = v =>
      Number.isFinite(Number(v))
        ? Math.max(-10000, Math.min(10000, Number(v)))
        : 0;

    room.states.set(socket.id, {
      id: socket.id,
      x: n(state.x),
      y: n(state.y),
      a: n(state.a),
      v: n(state.v),
      lap: Math.max(0, Math.min(99, Math.floor(n(state.lap)))),
      cp: Math.max(0, Math.min(99, Math.floor(n(state.cp)))),
      slip: Math.max(0, Math.min(500, n(state.slip))),
      at: Date.now()
    });
  });

  socket.on('room:leave', () => leave(socket));
  socket.on('disconnect', () => leave(socket));
});

function leave(socket) {
  const code = socket.data.room;
  if (!code) return;

  const room = rooms.get(code);
  socket.data.room = null;
  if (!room) return;

  room.players.delete(socket.id);
  room.states.delete(socket.id);
  socket.leave(code);

  if (!room.players.size) {
    rooms.delete(code);
    return;
  }

  if (room.hostId === socket.id)
    room.hostId = room.players.keys().next().value;

  if (room.status === 'racing' && room.players.size < 2)
    room.status = 'lobby';

  publish(room);
}

setInterval(() => {
  for (const room of rooms.values()) {
    if (room.status !== 'racing') continue;
    io.to(room.code).emit('player:states', [...room.states.values()]);
  }
}, 50);

server.listen(PORT, () =>
  console.log(`Monza Karting multiplayer listening on :${PORT}`)
);
