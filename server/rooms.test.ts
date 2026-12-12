import assert from 'node:assert/strict'
import test from 'node:test'
import { legalMoves } from '../src/game/board.ts'
import {
  answerDraw,
  cancel,
  confirmRank,
  rematch,
  createRoom,
  enter,
  offerDraw,
  play,
  resign,
  setRank,
  viewOf,
} from './rooms.ts'
import type { PieceType } from '../src/game/types.ts'

const now = 1_000_000

function room(choice: 'w' | 'b' | 'random' = 'w') {
  return createRoom(choice, 'ABCDEF', 'creator', now)
}

test('guest claim starts setup and a third secret is refused', () => {
  const game = room('random')
  assert.equal(enter(game, 'guest', now, () => 0), 'ok')
  assert.equal(game.creatorColor, 'w')
  assert.equal(game.phase, 'setup')
  assert.equal(enter(game, 'other', now, () => 0), 'full')
  assert.equal(viewOf(game, 'other', false), null)
  const guest = viewOf(game, 'guest', true)
  assert.equal(guest?.you, 'b')
  assert.equal(guest?.whiteRank, null)
  assert.deepEqual(guest?.blackRank, game.black)
})

test('fixed color is known before the guest arrives', () => {
  const game = room('b')
  const creator = viewOf(game, 'creator', false)
  assert.equal(creator?.you, 'b')
  assert.equal(creator?.phase, 'waiting')
  assert.equal(cancel(game, 'creator'), true)
})

test('cancel after join does nothing and setup stays hidden until ready', () => {
  const game = room('w')
  enter(game, 'guest', now, () => 0)
  assert.equal(cancel(game, 'creator'), false)
  const swapped = [...game.white] as PieceType[]
  const queen = swapped[3]
  swapped[3] = swapped[4]
  swapped[4] = queen
  assert.equal(setRank(game, 'guest', swapped, now), 'turn')
  assert.equal(setRank(game, 'creator', swapped, now), null)
  assert.equal(viewOf(game, 'guest', true)?.whiteRank, null)
  assert.equal(confirmRank(game, 'creator', now), null)
  assert.deepEqual(viewOf(game, 'guest', true)?.whiteRank, swapped)
  assert.equal(setRank(game, 'creator', game.white, now), 'turn')
  assert.equal(confirmRank(game, 'guest', now), null)
  assert.equal(game.phase, 'play')
})

test('a player can replace the queen with Death in an online match', () => {
  const game = room()
  enter(game, 'guest', now, () => 0)
  const rank = game.white.slice()
  rank[4] = 'd'
  assert.equal(setRank(game, 'creator', rank, now), 'rank')
  rank[4] = 'k'
  rank[3] = 'd'
  assert.equal(setRank(game, 'creator', rank, now), null)
  assert.equal(confirmRank(game, 'creator', now), null)
  assert.equal(confirmRank(game, 'guest', now), null)
  assert.equal(game.match?.pos.board[3]?.type, 'd')
})

test('a player can replace a knight or a bishop with a Shield', () => {
  const game = room()
  enter(game, 'guest', now, () => 0)
  const knight = game.white.slice()
  knight[1] = 's'
  assert.equal(setRank(game, 'creator', knight, now), null)
  const bishop = game.white.slice()
  bishop[2] = 's'
  assert.equal(setRank(game, 'creator', bishop, now), null)
})

test('rematch after a finished game returns both players to setup', () => {
  const game = room()
  enter(game, 'guest', now, () => 0)
  confirmRank(game, 'creator', now)
  confirmRank(game, 'guest', now)
  assert.equal(resign(game, 'creator', now), null)
  assert.equal(rematch(game, 'guest', now), null)
  assert.equal(game.phase, 'setup')
  assert.equal(game.result, null)
  assert.equal(game.match, null)
  assert.equal(game.whiteReady, false)
})

test('server accepts a legal move and rejects a foreign one', () => {
  const game = room('w')
  enter(game, 'guest', now, () => 0)
  confirmRank(game, 'creator', now)
  confirmRank(game, 'guest', now)
  const pawn = legalMoves(game.match!.pos).find((move) => move.from === 12 && move.to === 28)
  assert.ok(pawn)
  assert.equal(play(game, 'guest', 12, 28, null, now), 'turn')
  assert.equal(play(game, 'creator', 12, 28, null, now), null)
  assert.equal(game.match?.moves.length, 1)
  assert.equal(play(game, 'guest', 52, 53, null, now), 'illegal')
})

test('resign and draw follow the side to move', () => {
  const game = room('w')
  enter(game, 'guest', now, () => 0)
  confirmRank(game, 'creator', now)
  confirmRank(game, 'guest', now)
  assert.equal(offerDraw(game, 'guest', now), 'turn')
  assert.equal(offerDraw(game, 'creator', now), null)
  assert.equal(play(game, 'creator', 12, 28, null, now), null)
  assert.equal(game.drawOffer, 'w')
  assert.equal(answerDraw(game, 'guest', false, now), null)
  assert.equal(game.drawOffer, null)
  assert.equal(resign(game, 'guest', now), null)
  assert.deepEqual(game.result, { type: 'resign', winner: 'w' })
})
