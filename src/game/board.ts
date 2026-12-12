import type { Color, Move, Piece, PieceType, Position, Square } from './types.ts'

const KNIGHT: readonly (readonly [number, number])[] = [
  [1, 2],
  [2, 1],
  [-1, 2],
  [-2, 1],
  [1, -2],
  [2, -1],
  [-1, -2],
  [-2, -1],
]

const KING: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
]

const ROOK: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]

const BISHOP: readonly (readonly [number, number])[] = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
]

const PROMOTIONS: PieceType[] = ['q', 'r', 'b', 'n']

export function fileOf(sq: Square): number {
  return sq & 7
}

export function rankOf(sq: Square): number {
  return sq >> 3
}

export function sqOf(file: number, rank: number): Square {
  return rank * 8 + file
}

export function coords(name: string): Square {
  return name.charCodeAt(0) - 97 + (Number(name[1]) - 1) * 8
}

export function squareName(sq: Square): string {
  return `${String.fromCharCode(97 + fileOf(sq))}${rankOf(sq) + 1}`
}

export function opposite(color: Color): Color {
  return color === 'w' ? 'b' : 'w'
}

export function findKing(board: (Piece | null)[], color: Color): Square {
  for (let i = 0; i < 64; i++) {
    const piece = board[i]
    if (piece && piece.color === color && piece.type === 'k') return i
  }
  return -1
}

export function positionKey(pos: Position): string {
  let text = ''
  for (let i = 0; i < 64; i++) {
    const piece = pos.board[i]
    text += piece ? piece.color + piece.type : '.'
  }
  return `${text}|${pos.turn}|${pos.ep ?? '-'}`
}

export function createPosition(white: PieceType[], black: PieceType[]): Position {
  const board: (Piece | null)[] = Array.from({ length: 64 }, () => null)
  for (let file = 0; file < 8; file++) {
    board[file] = { color: 'w', type: white[file] }
    board[8 + file] = { color: 'w', type: 'p' }
    board[48 + file] = { color: 'b', type: 'p' }
    board[56 + file] = { color: 'b', type: black[file] }
  }
  return { board, turn: 'w', ep: null, halfmove: 0 }
}

export function parseBoard(
  rows: string[],
  turn: Color = 'w',
  ep: Square | null = null,
  halfmove = 0,
): Position {
  const board: (Piece | null)[] = Array.from({ length: 64 }, () => null)
  for (let row = 0; row < 8; row++) {
    const rank = 7 - row
    for (let file = 0; file < 8; file++) {
      const ch = rows[row][file]
      if (ch === '.' || ch === undefined) continue
      board[sqOf(file, rank)] = {
        color: ch === ch.toUpperCase() ? 'w' : 'b',
        type: ch.toLowerCase() as PieceType,
      }
    }
  }
  return { board, turn, ep, halfmove }
}

function onBoard(file: number, rank: number): boolean {
  return file >= 0 && file < 8 && rank >= 0 && rank < 8
}

export function squareAttacked(board: (Piece | null)[], target: Square, by: Color): boolean {
  const tf = fileOf(target)
  const tr = rankOf(target)
  for (const [df, dr] of KNIGHT) {
    const file = tf + df
    const rank = tr + dr
    if (!onBoard(file, rank)) continue
    const piece = board[sqOf(file, rank)]
    if (piece && piece.color === by && piece.type === 'n') return true
  }
  for (const [df, dr] of KING) {
    const file = tf + df
    const rank = tr + dr
    if (!onBoard(file, rank)) continue
    const piece = board[sqOf(file, rank)]
    if (piece && piece.color === by && (piece.type === 'k' || piece.type === 's')) return true
  }
  const pawnFromRank = by === 'w' ? tr - 1 : tr + 1
  for (const df of [-1, 1]) {
    const file = tf + df
    if (!onBoard(file, pawnFromRank)) continue
    const piece = board[sqOf(file, pawnFromRank)]
    if (piece && piece.color === by && piece.type === 'p') return true
  }
  if (slideHits(board, tf, tr, by, ROOK, ['r', 'q'])) return true
  if (slideHits(board, tf, tr, by, BISHOP, ['b', 'q'])) return true
  return false
}

function slideHits(
  board: (Piece | null)[],
  tf: number,
  tr: number,
  by: Color,
  dirs: readonly (readonly [number, number])[],
  types: PieceType[],
): boolean {
  for (const [df, dr] of dirs) {
    let file = tf + df
    let rank = tr + dr
    while (onBoard(file, rank)) {
      const piece = board[sqOf(file, rank)]
      if (piece) {
        if (piece.color === by && types.includes(piece.type)) return true
        break
      }
      file += df
      rank += dr
    }
  }
  return false
}

export function inCheck(pos: Position, color: Color): boolean {
  const king = findKing(pos.board, color)
  if (king < 0) return false
  return squareAttacked(pos.board, king, opposite(color))
}

export function applyMove(pos: Position, move: Move): Position {
  const board = pos.board.slice()
  const moving = board[move.from]
  if (!moving) return pos
  if (move.piece === 'd') {
    board[move.from] = board[move.to]
    board[move.to] = moving
    return {
      board,
      turn: opposite(pos.turn),
      ep: null,
      halfmove: 0,
    }
  }
  board[move.from] = null
  if (move.enPassant) {
    board[pos.turn === 'w' ? move.to - 8 : move.to + 8] = null
  }
  board[move.to] = move.promotion ? { color: moving.color, type: move.promotion } : moving
  let ep: Square | null = null
  if (move.piece === 'p' && Math.abs(move.to - move.from) === 16) {
    ep = (move.from + move.to) >> 1
  }
  const reset = move.piece === 'p' || move.captured !== null
  return {
    board,
    turn: opposite(pos.turn),
    ep,
    halfmove: reset ? 0 : pos.halfmove + 1,
  }
}

export function deathWinner(board: Position['board']): Color | null {
  for (let file = 0; file < 8; file++) {
    const white = board[56 + file]
    const black = board[file]
    if (white?.type === 'd' && white.color === 'w') return 'w'
    if (black?.type === 'd' && black.color === 'b') return 'b'
  }
  return null
}

function shieldGuardsEmpty(board: Position['board'], sq: Square, by: Color): boolean {
  const tf = fileOf(sq)
  const tr = rankOf(sq)
  for (const [df, dr] of KING) {
    const file = tf + df
    const rank = tr + dr
    if (!onBoard(file, rank)) continue
    const piece = board[sqOf(file, rank)]
    if (piece && piece.color === by && piece.type === 's') return true
  }
  return false
}

export function legalMoves(pos: Position): Move[] {
  const moves: Move[] = []
  const foe = opposite(pos.turn)
  for (const move of pseudoMoves(pos)) {
    if (!pos.board[move.to] && shieldGuardsEmpty(pos.board, move.to, foe)) continue
    const next = applyMove(pos, move)
    if (!inCheck(next, pos.turn)) moves.push(move)
  }
  return moves
}

function pseudoMoves(pos: Position): Move[] {
  const moves: Move[] = []
  const forward = pos.turn === 'w' ? 1 : -1
  const home = pos.turn === 'w' ? 1 : 6
  const last = pos.turn === 'w' ? 7 : 0
  for (let sq = 0; sq < 64; sq++) {
    const piece = pos.board[sq]
    if (!piece || piece.color !== pos.turn) continue
    const file = fileOf(sq)
    const rank = rankOf(sq)
    if (piece.type === 'd') {
      const steps = rank === home - forward ? 2 : 1
      for (let i = 1; i <= steps; i++) {
        const tr = rank + forward * i
        if (!onBoard(file, tr)) break
        if (pos.board[sqOf(file, tr)]?.type === 'k') break
        moves.push({
          from: sq,
          to: sqOf(file, tr),
          piece: 'd',
          captured: null,
          promotion: null,
          enPassant: false,
        })
      }
      continue
    }
    if (piece.type === 'p') {
      const rank1 = rank + forward
      if (onBoard(file, rank1)) {
        const ahead = sqOf(file, rank1)
        if (!pos.board[ahead]) {
          pushPawn(moves, pos.board, sq, ahead, rank1 === last)
          if (rank === home) {
            const rank2 = rank + forward * 2
            const jump = sqOf(file, rank2)
            if (!pos.board[jump]) pushPawn(moves, pos.board, sq, jump, false)
          }
        }
        for (const df of [-1, 1]) {
          const cf = file + df
          if (!onBoard(cf, rank1)) continue
          const target = sqOf(cf, rank1)
          const occ = pos.board[target]
          if (occ && occ.type !== 'k') pushPawn(moves, pos.board, sq, target, rank1 === last)
        }
      }
      if (pos.ep !== null && rankOf(pos.ep) === rank1 && Math.abs(fileOf(pos.ep) - file) === 1) {
        const capSq = sqOf(fileOf(pos.ep), rank)
        const cap = pos.board[capSq]
        if (cap && cap.type === 'p' && cap.color !== pos.turn && !pos.board[pos.ep]) {
          moves.push({
            from: sq,
            to: pos.ep,
            piece: 'p',
            captured: cap,
            promotion: null,
            enPassant: true,
          })
        }
      }
      continue
    }
    if (piece.type === 'n' || piece.type === 'k' || piece.type === 's') {
      const steps = piece.type === 'n' ? KNIGHT : KING
      for (const [df, dr] of steps) {
        const tf = file + df
        const tr = rank + dr
        if (!onBoard(tf, tr)) continue
        pushStep(moves, pos.board, sq, sqOf(tf, tr), piece.type)
      }
      continue
    }
    const dirs = piece.type === 'r' ? ROOK : piece.type === 'b' ? BISHOP : [...ROOK, ...BISHOP]
    for (const [df, dr] of dirs) {
      let tf = file + df
      let tr = rank + dr
      while (onBoard(tf, tr)) {
        const target = sqOf(tf, tr)
        const blocked = pushStep(moves, pos.board, sq, target, piece.type)
        if (blocked) break
        tf += df
        tr += dr
      }
    }
  }
  return moves
}

function pushPawn(
  moves: Move[],
  board: (Piece | null)[],
  from: Square,
  to: Square,
  promote: boolean,
): void {
  const captured = board[to]
  if (captured?.type === 'k' || captured?.type === 'd') return
  if (promote) {
    for (const promotion of PROMOTIONS) {
      moves.push({ from, to, piece: 'p', captured, promotion, enPassant: false })
    }
    return
  }
  moves.push({ from, to, piece: 'p', captured, promotion: null, enPassant: false })
}

function pushStep(
  moves: Move[],
  board: (Piece | null)[],
  from: Square,
  to: Square,
  piece: PieceType,
): boolean {
  const captured = board[to]
  if (captured?.type === 'k') return true
  if (captured?.type === 'd' && piece !== 'k') return true
  moves.push({ from, to, piece, captured, promotion: null, enPassant: false })
  return captured !== null
}

export function isDead(board: (Piece | null)[]): boolean {
  const white: PieceType[] = []
  const black: PieceType[] = []
  const bishopColors: number[] = []
  for (let sq = 0; sq < 64; sq++) {
    const piece = board[sq]
    if (!piece) continue
    if (piece.color === 'w') white.push(piece.type)
    else black.push(piece.type)
    if (piece.type === 'b') bishopColors.push((fileOf(sq) + rankOf(sq)) & 1)
  }
  const ws = white.slice().sort().join('')
  const bs = black.slice().sort().join('')
  if (ws === 'k' && bs === 'k') return true
  if ((ws === 'kn' && bs === 'k') || (ws === 'k' && bs === 'kn')) return true
  if ((ws === 'bk' && bs === 'k') || (ws === 'k' && bs === 'bk')) return true
  if (ws === 'bk' && bs === 'bk' && bishopColors.length === 2 && bishopColors[0] === bishopColors[1]) {
    return true
  }
  return false
}
