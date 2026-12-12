import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chooseMove } from './ai.ts'
import { applyMove, coords, legalMoves, parseBoard, positionKey } from './board.ts'
import { inspect, playMove, startMatch } from './match.ts'
import { formatMove } from './notation.ts'
import { ARMY_BUDGET, armyCost, isComputerSetup, pickComputerRank, validRank } from './setup.ts'
import { CLASSICAL, type Match } from './types.ts'

function step(match: Match, from: string, to: string) {
  const move = legalMoves(match.pos).find(
    (item) => item.from === coords(from) && item.to === coords(to) && !item.promotion,
  )
  if (!move) throw new Error(`нет хода ${from}-${to}`)
  return playMove(match, move)
}

test('армия сходится по очкам: щит вместо коня или слона', () => {
  assert.equal(armyCost([...CLASSICAL, ...'pppppppp']) , ARMY_BUDGET)
  assert.equal(validRank(CLASSICAL), true)
  assert.equal(validRank(['r', 's', 'b', 'q', 'k', 'b', 'n', 'r']), true)
  assert.equal(validRank(['r', 'n', 's', 'q', 'k', 's', 'n', 'r']), true)
  assert.equal(validRank(['r', 's', 's', 'd', 'k', 'b', 'n', 'r']), true)
  assert.equal(validRank(['r', 'n', 'b', 'q', 'k', 'b', 'n', 'n']), false)
  assert.equal(validRank(['r', 's', 's', 'q', 'k', 's', 'n', 'r']), false)
})

test('Смерть идёт только вперёд, может начать с двух клеток и проходит сквозь фигуры', () => {
  const pos = parseBoard(['.......k', '........', '........', '........', '........', '........', '..p.p...', 'K..D....'])
  const targets = () => legalMoves(pos).filter((m) => m.piece === 'd').map((m) => m.to)
  assert.deepEqual(targets(), [coords('d2'), coords('d3')])
  pos.board[coords('d2')] = { type: 'p', color: 'w' }
  assert.deepEqual(targets(), [coords('d2'), coords('d3')])
  const after = applyMove(pos, legalMoves(pos).find((m) => m.to === coords('d2'))!)
  assert.equal(after.board[coords('d2')]?.type, 'd')
  assert.equal(after.board[coords('d1')]?.type, 'p')
  const ep = parseBoard(['.......k', '........', '........', '...Dp...', '........', '........', '........', 'K.......'], 'w', coords('e6'))
  assert.deepEqual(legalMoves(ep).filter((m) => m.piece === 'd').map((m) => m.to), [coords('d6')])
})

test('Ладья, конь и пешка не берут Смерть и не проходят сквозь неё', () => {
  for (const death of ['D', 'd']) {
    const pos = parseBoard(['.......k', '........', '........', '........', `R..${death}....`, '..P..N..', '........', 'K.......'])
    const moves = legalMoves(pos)
    assert.ok(!moves.some((m) => m.to === coords('d4')))
    assert.ok(!moves.some((m) => m.from === coords('a4') && m.to === coords('e4')))
  }
})

test('Король останавливает Смерть и может её взять', () => {
  const blocked = parseBoard(['........', '........', '........', '...k....', '...D....', '........', '........', 'K.......'])
  assert.deepEqual(legalMoves(blocked).filter((m) => m.piece === 'd').map((m) => m.to), [])
  const hunt = parseBoard(['........', '........', '........', '....k...', '...D....', '........', '........', 'K.......'], 'b')
  const take = legalMoves(hunt).find((m) => m.from === coords('e5') && m.to === coords('d4'))
  assert.equal(take?.captured?.type, 'd')
  const after = applyMove(hunt, take!)
  assert.equal(after.board[coords('d4')]?.type, 'k')
  assert.equal(after.board[coords('d4')]?.color, 'b')
})

test('Смерть на противоположном краю сразу побеждает без превращения, даже если клетка занята', () => {
  for (const color of ['w', 'b'] as const) {
    const pos = parseBoard(['...n...k', '...D....', '........', '........', '........', '........', '....d...', 'K...N...'], color)
    const match = { pos, rep: new Map(), moves: [], result: null }
    const won = color === 'w' ? step(match, 'd7', 'd8') : step(match, 'e2', 'e1')
    assert.deepEqual(won.result, { type: 'death', winner: color })
    assert.equal(won.pos.board[won.moves[0].to]?.type, 'd')
    assert.equal(won.pos.board[won.moves[0].from]?.type, 'n')
    assert.equal(chooseMove(won.pos, won.rep), null)
  }
})

test('Щит ходит как король, закрывает пустые соседние клетки и не мешает взятиям', () => {
  const pos = parseBoard(['.......k', '........', '........', '....p...', '...S....', 'r..P....', '........', 'K.......'], 'b')
  const moves = legalMoves(pos)
  assert.equal(moves.some((m) => m.to === coords('c3') && !m.captured), false)
  assert.equal(moves.some((m) => m.to === coords('e4') && !m.captured), false)
  assert.equal(moves.find((m) => m.from === coords('e5') && m.to === coords('d4'))?.captured?.type, 's')
  assert.equal(moves.find((m) => m.from === coords('a3') && m.to === coords('d3'))?.captured?.type, 'p')
  const asKing = parseBoard(['.......k', '........', '........', '........', '........', '........', '........', 'KS......'])
  assert.deepEqual(
    legalMoves(asKing).filter((m) => m.from === coords('b1')).map((m) => m.to).sort((a, b) => a - b),
    [coords('a2'), coords('b2'), coords('c1'), coords('c2')].sort((a, b) => a - b),
  )
})

test('в классической расстановке 39 ходов, включая взятие своих', () => {
  const match = startMatch(CLASSICAL, CLASSICAL)
  const moves = legalMoves(match.pos)
  assert.equal(moves.length, 39)
  assert.equal(
    moves.some(
      (move) =>
        move.from === coords('b1') &&
        move.to === coords('d2') &&
        move.captured?.color === 'w' &&
        move.captured.type === 'p',
    ),
    true,
  )
  assert.equal(
    moves.some(
      (move) => move.from === coords('e1') && move.to === coords('d1') && move.captured?.type === 'q',
    ),
    true,
  )
})

test('нельзя открыть своего короля и нельзя взять короля', () => {
  const blocked = parseBoard(['....r..k', '........', '........', '........', '........', '........', '....N...', '....K...'])
  const knightMoves = legalMoves(blocked).filter((move) => move.piece === 'n')
  assert.equal(knightMoves.length, 0)
  assert.equal(legalMoves(blocked).some((move) => move.to === coords('d1')), true)

  const ownKing = parseBoard(['k.......', '........', '........', '........', '........', '........', '........', '...RK...'])
  assert.equal(legalMoves(ownKing).some((move) => move.to === coords('e1')), false)

  const enemyKing = parseBoard(['k.......', 'Q.......', '........', '........', '........', '........', '........', '.......K'])
  assert.equal(legalMoves(enemyKing).some((move) => move.to === coords('a8')), false)
})

test('взятие на проходе снимает пешку соперника', () => {
  let match = startMatch(CLASSICAL, CLASSICAL)
  match = step(match, 'e2', 'e4')
  match = step(match, 'a7', 'a6')
  match = step(match, 'e4', 'e5')
  match = step(match, 'd7', 'd5')
  assert.equal(match.pos.ep, coords('d6'))
  match = step(match, 'e5', 'd6')
  assert.equal(match.pos.board[coords('d5')], null)
  assert.equal(match.pos.board[coords('d6')]?.type, 'p')
  assert.equal(match.pos.board[coords('d6')]?.color, 'w')
})

test('превращение даёт четыре фигуры, в том числе при взятии своей', () => {
  const quiet = parseBoard(['........', 'P.......', '........', '........', '........', '........', '........', 'K.....k.'])
  const promotions = legalMoves(quiet).filter((move) => move.from === coords('a7') && move.to === coords('a8'))
  assert.deepEqual(promotions.map((move) => move.promotion).sort(), ['b', 'n', 'q', 'r'])

  const capture = parseBoard(['.R......', 'P.......', '........', '........', '........', '........', '........', 'K.....k.'])
  const own = legalMoves(capture).filter((move) => move.to === coords('b8') && move.promotion)
  assert.equal(own.length, 4)
  assert.equal(own[0].captured?.color, 'w')
})

test('мат, пат, 50 ходов, повторение и мёртвые позиции', () => {
  const beforeMate = parseBoard(['...Q...k', '.....K..', '........', '........', '........', '........', '........', '........'])
  const mateMove = legalMoves(beforeMate).find((move) => move.to === coords('g8'))
  if (!mateMove) throw new Error('нет мата')
  const mated = playMove({ pos: beforeMate, moves: [], rep: new Map(), result: null }, mateMove)
  assert.deepEqual(mated.result, { type: 'mate', winner: 'w' })
  assert.equal(mated.pos.board[coords('h8')]?.type, 'k')
  assert.equal(formatMove(beforeMate, mateMove), 'Фg8#')

  const stalemate = parseBoard(['k.......', '........', '.Q......', '........', '........', '........', '........', 'K.......'], 'b')
  assert.deepEqual(inspect(stalemate, 1), { type: 'stalemate' })

  const fifty = parseBoard(['k.......', '........', '........', '........', '........', '........', '........', 'R......K'], 'w', null, 99)
  const rook = legalMoves(fifty).find((move) => move.from === coords('a1') && move.to === coords('a2'))
  if (!rook) throw new Error('нет хода ладьи')
  assert.deepEqual(playMove({ pos: fifty, moves: [], rep: new Map(), result: null }, rook).result, { type: 'fifty' })

  const dancePos = parseBoard(['...k....', '........', '........', '........', '........', '........', '........', 'R..K....'])
  let dance: Match = {
    pos: dancePos,
    moves: [],
    rep: new Map([[positionKey(dancePos), 1]]),
    result: null,
  }
  const path = ['d1c1', 'd8c8', 'c1d1', 'c8d8', 'd1c1', 'd8c8', 'c1d1', 'c8d8']
  for (let i = 0; i < path.length; i++) {
    const from = path[i].slice(0, 2)
    const to = path[i].slice(2)
    dance = step(dance, from, to)
    if (i < path.length - 1) assert.equal(dance.result, null)
  }
  assert.deepEqual(dance.result, { type: 'repetition' })

  assert.equal(inspect(parseBoard(['k.......', '........', '........', '........', '........', '........', '........', 'K.......']), 1)?.type, 'dead')
  assert.equal(inspect(parseBoard(['k.......', '........', '........', '........', '........', '........', '........', 'KN......']), 1)?.type, 'dead')
  assert.equal(inspect(parseBoard(['k.......', '........', '........', '........', '........', '........', '........', 'KB......']), 1)?.type, 'dead')
  assert.equal(inspect(parseBoard(['.b..k...', '........', '........', '........', '........', '........', '........', 'B...K...']), 1)?.type, 'dead')
  assert.equal(inspect(parseBoard(['k.......', '........', '........', '........', '........', '........', '........', 'NN.K....']), 1), null)
  assert.equal(inspect(parseBoard(['..b.k...', '........', '........', '........', '........', '........', '........', 'B...K...']), 1), null)
})

test('запись хода и расстановка компьютера', () => {
  const match = startMatch(CLASSICAL, CLASSICAL)
  const pawn = legalMoves(match.pos).find((move) => move.from === coords('e2') && move.to === coords('e4'))
  if (!pawn) throw new Error('нет e4')
  assert.equal(formatMove(match.pos, pawn), 'e4')
  const knight = legalMoves(match.pos).find((move) => move.from === coords('b1') && move.to === coords('d2'))
  if (!knight) throw new Error('нет взятия')
  assert.equal(formatMove(match.pos, knight), 'Кxd2')

  for (let i = 0; i < 25; i++) {
    assert.equal(isComputerSetup(pickComputerRank(() => ((i * 17 + 3) % 100) / 100)), true)
  }
})

test('компьютер возвращает допустимый ход', () => {
  const match = startMatch(CLASSICAL, CLASSICAL)
  const move = chooseMove(match.pos, match.rep)
  assert.notEqual(move, null)
  assert.equal(
    legalMoves(match.pos).some(
      (item) => item.from === move?.from && item.to === move.to && item.promotion === move.promotion,
    ),
    true,
  )
})
