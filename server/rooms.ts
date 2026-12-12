import { legalMoves } from '../src/game/board.ts'
import { playMove, startMatch } from '../src/game/match.ts'
import { CLASSICAL } from '../src/game/types.ts'
import type { Color, GameResult, Match, Move, PieceType } from '../src/game/types.ts'

export type Choice = Color | 'random'

export type Room = {
  code: string
  lastSeen: number
  choice: Choice
  creatorSecret: string
  guestSecret: string | null
  creatorColor: Color | null
  white: PieceType[]
  black: PieceType[]
  whiteReady: boolean
  blackReady: boolean
  phase: 'waiting' | 'setup' | 'play'
  match: Match | null
  result: GameResult | null
  drawOffer: Color | null
}

export type SeatView = {
  code: string
  phase: Room['phase']
  you: Color | null
  guestJoined: boolean
  opponentOnline: boolean
  setupTurn: Color | null
  yourRank: PieceType[] | null
  whiteRank: PieceType[] | null
  blackRank: PieceType[] | null
  moves: Move[]
  turn: Color | null
  result: GameResult | null
  drawOffer: Color | null
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const ROOM_TTL = 24 * 60 * 60 * 1000

export function makeCode(rand: () => number, length = 6): string {
  let code = ''
  for (let i = 0; i < length; i++) code += ALPHABET[Math.floor(rand() * ALPHABET.length)]
  return code
}

export function makeSecret(rand: () => number): string {
  return makeCode(rand, 24)
}

export function validRank(rank: PieceType[]): boolean {
  if (rank.length !== 8) return false
  const counts = { k: 0, q: 0, r: 0, b: 0, n: 0, d: 0 }
  for (const piece of rank) {
    if (typeof piece !== 'string' || piece === 'p' || !Object.hasOwn(counts, piece)) return false
    counts[piece] += 1
  }
  return counts.k === 1 && counts.q + counts.d === 1 && counts.r === 2 && counts.b === 2 && counts.n === 2
}

export function createRoom(choice: Choice, code: string, creatorSecret: string, now: number): Room {
  return {
    code,
    lastSeen: now,
    choice,
    creatorSecret,
    guestSecret: null,
    creatorColor: choice === 'random' ? null : choice,
    white: [...CLASSICAL],
    black: [...CLASSICAL],
    whiteReady: false,
    blackReady: false,
    phase: 'waiting',
    match: null,
    result: null,
    drawOffer: null,
  }
}

export function seatOf(room: Room, secret: string): Color | 'creator' | null {
  if (secret === room.creatorSecret) return room.creatorColor ?? 'creator'
  if (room.guestSecret && secret === room.guestSecret && room.creatorColor) return room.creatorColor === 'w' ? 'b' : 'w'
  return null
}

export function enter(room: Room, secret: string, now: number, rand: () => number): 'ok' | 'full' {
  room.lastSeen = now
  if (secret === room.creatorSecret) return 'ok'
  if (room.guestSecret === secret) return 'ok'
  if (room.guestSecret) return 'full'
  room.guestSecret = secret
  if (!room.creatorColor) room.creatorColor = rand() < 0.5 ? 'w' : 'b'
  room.phase = 'setup'
  return 'ok'
}

export function cancel(room: Room, secret: string): boolean {
  return secret === room.creatorSecret && room.guestSecret === null
}

function colorOf(room: Room, secret: string): Color | null {
  const seat = seatOf(room, secret)
  return seat === 'w' || seat === 'b' ? seat : null
}

export function setRank(room: Room, secret: string, rank: PieceType[], now: number): string | null {
  if (room.result || room.phase !== 'setup') return 'closed'
  const color = colorOf(room, secret)
  if (!color) return 'seat'
  if (setupTurn(room) !== color) return 'turn'
  if (!validRank(rank)) return 'rank'
  room.lastSeen = now
  if (color === 'w') room.white = [...rank]
  else room.black = [...rank]
  return null
}

export function confirmRank(room: Room, secret: string, now: number): string | null {
  if (room.result || room.phase !== 'setup') return 'closed'
  const color = colorOf(room, secret)
  if (!color || setupTurn(room) !== color) return 'turn'
  room.lastSeen = now
  if (color === 'w') room.whiteReady = true
  else {
    room.blackReady = true
    room.phase = 'play'
    room.match = startMatch(room.white, room.black)
    room.result = room.match.result
  }
  return null
}

export function play(room: Room, secret: string, from: number, to: number, promotion: PieceType | null, now: number): string | null {
  if (room.phase !== 'play' || !room.match || room.result) return 'closed'
  const color = colorOf(room, secret)
  if (!color || room.match.pos.turn !== color) return 'turn'
  const hits = legalMoves(room.match.pos).filter((move) => move.from === from && move.to === to)
  if (hits.length === 0) return 'illegal'
  const move = promotion ? hits.find((item) => item.promotion === promotion) : hits.find((item) => item.promotion === null)
  if (!move) return 'promotion'
  room.lastSeen = now
  if (room.drawOffer && room.drawOffer !== color) room.drawOffer = null
  room.match = playMove(room.match, move)
  room.result = room.match.result
  return null
}

export function rematch(room: Room, secret: string, now: number): string | null {
  if (!room.result || room.phase !== 'play' || !room.guestSecret) return 'closed'
  if (secret !== room.creatorSecret && secret !== room.guestSecret) return 'seat'
  room.lastSeen = now
  room.white = [...CLASSICAL]
  room.black = [...CLASSICAL]
  room.whiteReady = false
  room.blackReady = false
  room.phase = 'setup'
  room.match = null
  room.result = null
  room.drawOffer = null
  return null
}

export function resign(room: Room, secret: string, now: number): string | null {
  if (room.result || room.phase === 'waiting') return 'closed'
  const color = colorOf(room, secret)
  if (!color) return 'seat'
  room.lastSeen = now
  room.result = { type: 'resign', winner: color === 'w' ? 'b' : 'w' }
  room.drawOffer = null
  return null
}

export function offerDraw(room: Room, secret: string, now: number): string | null {
  if (room.phase !== 'play' || !room.match || room.result || room.drawOffer) return 'closed'
  const color = colorOf(room, secret)
  if (!color || room.match.pos.turn !== color) return 'turn'
  room.lastSeen = now
  room.drawOffer = color
  return null
}

export function answerDraw(room: Room, secret: string, accept: boolean, now: number): string | null {
  if (room.phase !== 'play' || !room.match || room.result || !room.drawOffer) return 'closed'
  const color = colorOf(room, secret)
  if (!color || room.drawOffer === color || room.match.pos.turn !== color) return 'turn'
  room.lastSeen = now
  room.drawOffer = null
  if (accept) room.result = { type: 'agreement' }
  return null
}

export function setupTurn(room: Room): Color | null {
  if (room.phase !== 'setup' || room.result) return null
  return room.whiteReady ? 'b' : 'w'
}

function revealed(room: Room, viewer: Color | null, color: Color): PieceType[] | null {
  const ready = color === 'w' ? room.whiteReady : room.blackReady
  if (viewer === color || ready || room.phase === 'play') return color === 'w' ? room.white : room.black
  return null
}

export function viewOf(room: Room, secret: string, opponentOnline: boolean): SeatView | null {
  if (secret !== room.creatorSecret && secret !== room.guestSecret) return null
  const seat = seatOf(room, secret)
  const you = seat === 'w' || seat === 'b' ? seat : null
  return {
    code: room.code,
    phase: room.phase,
    you,
    guestJoined: room.guestSecret !== null,
    opponentOnline,
    setupTurn: setupTurn(room),
    yourRank: you === 'w' ? room.white : you === 'b' ? room.black : null,
    whiteRank: revealed(room, you, 'w'),
    blackRank: revealed(room, you, 'b'),
    moves: room.match?.moves ?? [],
    turn: room.match?.pos.turn ?? null,
    result: room.result,
    drawOffer: room.drawOffer,
  }
}

export function expired(room: Room, now: number): boolean {
  return now - room.lastSeen > ROOM_TTL
}
