// Render web service for Paint World Sphere (static client + WebSocket relay).
const fs = require('fs');
const http = require('http');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = __dirname;
const rooms = new Map();
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

function broadcastRoom(roomId, payloadObj, excludeClientId = null) {
  const room = rooms.get(roomId);
  if (!room) return;
  const raw = JSON.stringify(payloadObj);
  for (const [cid, member] of room.entries()) {
    if (excludeClientId && cid === excludeClientId) continue;
    if (member.ws.readyState === 1) member.ws.send(raw);
  }
}

function broadcastMembers(roomId) {
  const room = rooms.get(roomId);
  if (!room) return;
  const members = Array.from(room.values()).map(({ clientId, name, teamId }) => ({ clientId, name, teamId }));
  broadcastRoom(roomId, { type: 'ROOM_MEMBERS', roomId, members });
}

function pickAvailableTeam(room, preferredTeamId) {
  const used = new Set(Array.from(room.values()).map(member => member.teamId));
  if (preferredTeamId && !used.has(preferredTeamId)) return preferredTeamId;
  for (const teamId of [1, 2, 3, 4]) {
    if (!used.has(teamId)) return teamId;
  }
  return preferredTeamId || 1;
}

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url || '/', 'http://localhost').pathname);
  } catch {
    res.writeHead(400).end('Bad Request\n');
    return;
  }

  if (pathname === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }).end('ok\n');
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end('Method Not Allowed\n');
    return;
  }

  const relativePath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const filePath = path.resolve(PUBLIC_DIR, relativePath);
  if (filePath !== PUBLIC_DIR && !filePath.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403).end('Forbidden\n');
    return;
  }

  fs.readFile(filePath, (error, contents) => {
    if (error) {
      if (pathname === '/' && error.code === 'ENOENT') {
        res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Add Paint_World_Sphere_V4_Online_Sound.html as index.html to serve the game.\n');
        return;
      }
      res.writeHead(error.code === 'ENOENT' ? 404 : 500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(error.code === 'ENOENT' ? 'Not Found\n' : 'Internal Server Error\n');
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff'
    });
    if (req.method === 'HEAD') res.end();
    else res.end(contents);
  });
});

const wss = new WebSocketServer({ server, maxPayload: 64 * 1024 });
wss.on('connection', ws => {
  let joinedRoomId = null;
  let joinedClientId = null;

  ws.on('message', data => {
    let msg;
    try {
      msg = JSON.parse(data.toString());
    } catch {
      return;
    }

    if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return;

    if (msg.type === 'JOIN_ROOM') {
      const roomId = String(msg.roomId || 'SPHERE1').trim().toUpperCase().slice(0, 16);
      const clientId = String(msg.clientId || ('p_' + Math.random().toString(36).slice(2, 9))).slice(0, 64);
      const name = String(msg.name || 'プレイヤー').trim().slice(0, 12);
      const requestedTeamId = Number(msg.preferredTeamId) || 1;
      const preferredTeamId = [1, 2, 3, 4].includes(requestedTeamId) ? requestedTeamId : 1;

      if (!roomId || !clientId) return;
      if (joinedRoomId && joinedClientId) {
        const previousRoom = rooms.get(joinedRoomId);
        if (previousRoom && previousRoom.get(joinedClientId)?.ws === ws) {
          previousRoom.delete(joinedClientId);
          if (previousRoom.size) broadcastMembers(joinedRoomId);
          else rooms.delete(joinedRoomId);
        }
      }

      if (!rooms.has(roomId)) rooms.set(roomId, new Map());
      const room = rooms.get(roomId);
      const teamId = pickAvailableTeam(room, preferredTeamId);
      joinedRoomId = roomId;
      joinedClientId = clientId;
      room.set(clientId, { ws, clientId, name, teamId });
      broadcastMembers(roomId);
      return;
    }

    if (msg.type === 'CHANGE_TEAM' && joinedRoomId && joinedClientId) {
      const room = rooms.get(joinedRoomId);
      const member = room && room.get(joinedClientId);
      const teamId = Number(msg.teamId);
      if (member && [1, 2, 3, 4].includes(teamId)) {
        member.teamId = teamId;
        broadcastMembers(joinedRoomId);
      }
      return;
    }

    if (joinedRoomId) {
      broadcastRoom(joinedRoomId, msg, joinedClientId);
    }
  });

  ws.on('close', () => {
    if (!joinedRoomId || !joinedClientId) return;
    const room = rooms.get(joinedRoomId);
    if (!room || room.get(joinedClientId)?.ws !== ws) return;
    room.delete(joinedClientId);
    if (room.size === 0) rooms.delete(joinedRoomId);
    else broadcastMembers(joinedRoomId);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Paint World Sphere listening on port ${PORT}`);
});
