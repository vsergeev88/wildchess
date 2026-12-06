import { CLASSICAL, type PieceType } from './types.ts'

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
