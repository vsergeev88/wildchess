import { createServer } from 'node:http'
import { randomInt } from 'node:crypto'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { WebSocketServer } from 'ws'
import type { WebSocket } from 'ws'
import {
  answerDraw,
  cancel,
  confirmRank,
  createRoom,
  enter,
  expired,
  makeCode,
  makeSecret,
  offerDraw,
  play,
  rematch,
  resign,
  setRank,
  viewOf,
} from './rooms.ts'
import type { Choice, Room } from './rooms.ts'
import type { PieceType } from '../src/game/types.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dist = path.join(root, 'dist')
const port = Number(process.env.PORT ?? 8787)
const rand = () => randomInt(0, 0x100000000) / 0x100000000

type Client = { socket: WebSocket; secret: string }

const rooms = new Map<string, Room>()
const clients = new Map<string, Set<Client>>()

function touchSweep(now = Date.now()) {
  for (const [code, room] of rooms) {
    if (expired(room, now)) {
      rooms.delete(code)
      const group = clients.get(code)
      group?.forEach((client) => client.socket.close())
      clients.delete(code)
    }
  }
}

setInterval(() => touchSweep(), 60_000).unref()

function groupOf(code: string): Set<Client> {
  let group = clients.get(code)
  if (!group) {
    group = new Set()
    clients.set(code, group)
  }
  return group
}

function online(room: Room, secret: string): boolean {
  const other = secret === room.creatorSecret ? room.guestSecret : room.creatorSecret
  if (!other) return false
  const group = clients.get(room.code)
  if (!group) return false
  for (const client of group) if (client.secret === other) return true
  return false
}

function broadcast(room: Room) {
  const group = clients.get(room.code)
  if (!group) return
  for (const client of group) {
    const state = viewOf(room, client.secret, online(room, client.secret))
    if (state) client.socket.send(JSON.stringify({ type: 'state', state }))
  }
}

function freshCode(): string {
  for (let i = 0; i < 20; i++) {
    const code = makeCode(rand)
    if (!rooms.has(code)) return code
  }
  return makeCode(rand) + makeCode(rand, 2)
}

function sendJson(res: import('node:http').ServerResponse, status: number, body: unknown) {
  const raw = JSON.stringify(body)
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(raw)
}

function readBody(req: import('node:http').IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > 100_000) reject(new Error('size'))
      else chunks.push(chunk)
    })
    req.on('end', () => {
      if (chunks.length === 0) return resolve({})
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch {
        reject(new Error('json'))
      }
    })
    req.on('error', reject)
  })
}

function choiceOf(value: unknown): Choice | null {
  return value === 'w' || value === 'b' || value === 'random' ? value : null
}

function pieceOf(value: unknown): PieceType | null {
  return value === 'q' || value === 'r' || value === 'b' || value === 'n' ? value : null
}

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.woff2': 'font/woff2',
}

async function serveStatic(urlPath: string, res: import('node:http').ServerResponse) {
  const relative = decodeURIComponent(urlPath.split('?')[0] ?? '/')
  const target = path.normalize(path.join(dist, relative))
  if (!target.startsWith(dist)) {
    res.writeHead(403)
    res.end()
    return
  }
  const file = await existingFile(target)
  const chosen = file ?? path.join(dist, 'index.html')
  const body = await readFile(chosen)
  const ext = path.extname(chosen)
  const headers: Record<string, string> = {
    'content-type': types[ext] ?? 'application/octet-stream',
  }
  if (ext === '.html') {
    headers.link = '</llms.txt>; rel="describedby"; type="text/plain", </llms-full.txt>; rel="alternate"; type="text/plain"'
  }
  res.writeHead(200, headers)
  res.end(body)
}

async function existingFile(target: string): Promise<string | null> {
  try {
    const info = await stat(target)
    if (info.isDirectory()) {
      const index = path.join(target, 'index.html')
      await stat(index)
      return index
    }
    return target
  } catch {
    return null
  }
}

const server = createServer(async (req, res) => {
  touchSweep()
  const url = new URL(req.url ?? '/', 'http://localhost')
  try {
    if (req.method === 'GET' && url.pathname === '/api/health') {
      sendJson(res, 200, { ok: true })
      return
    }
    if (req.method === 'POST' && url.pathname === '/api/rooms') {
      const body = await readBody(req)
      const choice = choiceOf(typeof body === 'object' && body ? (body as { choice?: unknown }).choice : null)
      if (!choice) {
        sendJson(res, 400, { error: 'choice' })
        return
      }
      const code = freshCode()
      const secret = makeSecret(rand)
      const room = createRoom(choice, code, secret, Date.now())
      rooms.set(code, room)
      sendJson(res, 200, { code, secret })
      return
    }
    const enterMatch = url.pathname.match(/^\/api\/rooms\/([A-Za-z0-9]{6})\/enter$/)
    if (req.method === 'POST' && enterMatch) {
      const code = enterMatch[1]!.toUpperCase()
      const room = rooms.get(code)
      if (!room || expired(room, Date.now())) {
        rooms.delete(code)
        sendJson(res, 404, { error: 'missing' })
        return
      }
      const body = await readBody(req)
      const secret = typeof body === 'object' && body ? String((body as { secret?: unknown }).secret ?? '') : ''
      if (!secret) {
        sendJson(res, 400, { error: 'secret' })
        return
      }
      const result = enter(room, secret, Date.now(), rand)
      if (result === 'full') {
        sendJson(res, 409, { error: 'full' })
        return
      }
      sendJson(res, 200, { secret, state: viewOf(room, secret, online(room, secret)) })
      broadcast(room)
      return
    }
    const cancelMatch = url.pathname.match(/^\/api\/rooms\/([A-Za-z0-9]{6})\/cancel$/)
    if (req.method === 'POST' && cancelMatch) {
      const code = cancelMatch[1]!.toUpperCase()
      const room = rooms.get(code)
      const body = await readBody(req)
      const secret = typeof body === 'object' && body ? String((body as { secret?: unknown }).secret ?? '') : ''
      if (!room || !cancel(room, secret)) {
        sendJson(res, 409, { error: 'closed' })
        return
      }
      rooms.delete(code)
      const group = clients.get(code)
      group?.forEach((client) => client.socket.close())
      clients.delete(code)
      sendJson(res, 200, { ok: true })
      return
    }
    if (url.pathname.startsWith('/api/')) {
      sendJson(res, 404, { error: 'missing' })
      return
    }
    await serveStatic(url.pathname, res)
  } catch {
    sendJson(res, 400, { error: 'bad' })
  }
})

const sockets = new WebSocketServer({ noServer: true })

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url ?? '/', 'http://localhost')
  if (url.pathname !== '/ws') {
    socket.destroy()
    return
  }
  sockets.handleUpgrade(req, socket, head, (ws) => {
    const code = (url.searchParams.get('code') ?? '').toUpperCase()
    const secret = url.searchParams.get('secret') ?? ''
    const room = rooms.get(code)
    if (!room || expired(room, Date.now()) || (secret !== room.creatorSecret && secret !== room.guestSecret)) {
      ws.close(4404, 'missing')
      return
    }
    room.lastSeen = Date.now()
    const group = groupOf(code)
    const client = { socket: ws, secret }
    group.add(client)
    const send = () => {
      const state = viewOf(room, secret, online(room, secret))
      if (state) ws.send(JSON.stringify({ type: 'state', state }))
    }
    send()
    broadcast(room)
    const ping = setInterval(() => {
      if (ws.readyState === ws.OPEN) ws.ping()
    }, 25_000)
    ws.on('message', (raw) => {
      let message: { type?: string; rank?: PieceType[]; from?: number; to?: number; promotion?: PieceType | null }
      try {
        message = JSON.parse(String(raw))
      } catch {
        return
      }
      const now = Date.now()
      let error: string | null = null
      if (message.type === 'rank' && Array.isArray(message.rank)) error = setRank(room, secret, message.rank, now)
      else if (message.type === 'ready') error = confirmRank(room, secret, now)
      else if (message.type === 'move') error = play(room, secret, Number(message.from), Number(message.to), message.promotion ? pieceOf(message.promotion) : null, now)
      else if (message.type === 'resign') error = resign(room, secret, now)
      else if (message.type === 'rematch') error = rematch(room, secret, now)
      else if (message.type === 'offer') error = offerDraw(room, secret, now)
      else if (message.type === 'accept') error = answerDraw(room, secret, true, now)
      else if (message.type === 'decline') error = answerDraw(room, secret, false, now)
      else if (message.type === 'cancel') {
        if (cancel(room, secret)) {
          rooms.delete(code)
          group.forEach((item) => item.socket.close())
          clients.delete(code)
          return
        }
        error = 'closed'
      }
      if (error) ws.send(JSON.stringify({ type: 'error', error }))
      if (rooms.has(code)) broadcast(room)
    })
    ws.on('close', () => {
      clearInterval(ping)
      group.delete(client)
      if (rooms.has(code)) broadcast(room)
    })
  })
})

server.listen(port, () => {
  console.log(`wildchess listening on ${port}`)
})
