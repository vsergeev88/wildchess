import { CLASSICAL, type PieceType } from './types.ts'

export function validRank(rank: PieceType[]): boolean {
  if (rank.length !== 8) return false
  const counts = { k: 0, q: 0, r: 0, b: 0, n: 0, d: 0, s: 0 }
  for (const piece of rank) {
    if (typeof piece !== 'string' || piece === 'p' || !Object.hasOwn(counts, piece)) return false
    counts[piece] += 1
  }
  return counts.k === 1 && counts.q + counts.d === 1 && counts.r === 2 && counts.b === 2 && counts.n + counts.s === 2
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
