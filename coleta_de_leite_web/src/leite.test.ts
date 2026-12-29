import { expect, test } from 'vitest'
import { agitacao, alturaEm, criarLeite, mover, tocar } from './leite'

const correr = (l: ReturnType<typeof criarLeite>, s: number, inclinacao = 0, dt = 1 / 60) => {
  for (let t = 0; t < s; t += dt) mover(l, dt, inclinacao)
}

test('acelerar joga o leite para a traseira', () => {
  const l = criarLeite()
  correr(l, 0.3, 10)
  expect(alturaEm(l, 0)).toBeGreaterThan(2)
  expect(alturaEm(l, 1)).toBeLessThan(-2)
})

test('o balanço não muda o volume e se acalma', () => {
  const l = criarLeite()
  tocar(l, 0.3, 40)
  correr(l, 0.2)
  const pontos = Array.from({ length: 200 }, (_, i) => alturaEm(l, (i + 0.5) / 200))
  expect(pontos.reduce((a, b) => a + b) / 200).toBeCloseTo(0, 5)
  expect(agitacao(l)).toBeGreaterThan(1)
  correr(l, 10)
  expect(agitacao(l)).toBeLessThan(0.05)
})

test('continua estável com quadros lentos', () => {
  const l = criarLeite()
  tocar(l, 0.5, 60)
  correr(l, 20, 8, 0.05)
  expect(Math.abs(alturaEm(l, 0))).toBeLessThan(12)
})
