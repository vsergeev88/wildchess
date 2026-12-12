import { CLASSICAL, type PieceType } from './types.ts'

export const PIECE_COST: Record<PieceType, number> = {
  k: 0,
  q: 9,
  r: 5,
  b: 3,
  n: 3,
  p: 1,
  d: 9,
  s: 3,
}

export const STOCK: Record<PieceType, number> = {
  k: 1,
  q: 1,
  r: 2,
  b: 2,
  n: 2,
  p: 8,
  d: 1,
  s: 2,
}

export const ARMY_BUDGET = 39

export function armyCost(pieces: Iterable<PieceType>): number {
  let total = 0
  for (const piece of pieces) total += PIECE_COST[piece]
  return total
}

export function validRank(rank: PieceType[]): boolean {
  if (rank.length !== 8) return false
  const counts: Record<PieceType, number> = { k: 0, q: 0, r: 0, b: 0, n: 0, p: 0, d: 0, s: 0 }
  for (const piece of rank) {
    if (typeof piece !== 'string' || !Object.hasOwn(counts, piece) || piece === 'p') return false
    counts[piece] += 1
    if (counts[piece] > STOCK[piece]) return false
  }
  return counts.k === 1 && armyCost(rank) + 8 * PIECE_COST.p === ARMY_BUDGET
}

function permutations(items: PieceType[]): PieceType[][] {
  const out: PieceType[][] = []
  const used = items.map(() => false)
  const current: PieceType[] = []
  const seen = new Set<string>()
  const walk = () => {
    if (current.length === items.length) {
      const stamp = current.join('')
      if (!seen.has(stamp)) {
        seen.add(stamp)
        out.push([...current])
      }
      return
    }
    for (let i = 0; i < items.length; i++) {
      if (used[i]) continue
      used[i] = true
      current.push(items[i])
      walk()
      current.pop()
      used[i] = false
    }
  }
  walk()
  return out
}

export function isComputerSetup(rank: PieceType[]): boolean {
  const firstBishop = rank.indexOf('b')
  const secondBishop = rank.lastIndexOf('b')
  if (firstBishop < 0 || firstBishop === secondBishop || (firstBishop & 1) === (secondBishop & 1)) {
    return false
  }
  const king = rank.indexOf('k')
  if (king < 2 || king > 5) return false
  const firstRook = rank.indexOf('r')
  const secondRook = rank.lastIndexOf('r')
  if (!(firstRook < king && king < secondRook)) return false
  const queen = rank.indexOf('q')
  return queen === 3 || queen === 4
}

const POOL = permutations([...CLASSICAL]).filter(isComputerSetup)

export function pickComputerRank(rand: () => number = Math.random): PieceType[] {
  return [...POOL[Math.floor(rand() * POOL.length)]]
}
