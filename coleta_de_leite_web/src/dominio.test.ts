import { expect, test } from 'vitest'
import { dataBr, dataLocal, decimosDe, diaEMes, diasAtras, lerDecimal, lerInteiro, resumir, temperaturaInteira } from './dominio'

test('soma só o leite aprovado', () => {
  expect(
    resumir(1000, [
      { litros: 300, alizarol: 'Aprovado' },
      { litros: 500, alizarol: 'Não Aprovado' },
      { litros: 200, alizarol: 'Aprovado' },
    ]),
  ).toEqual({ litros: 500, produtores: 2, livre: 500, excesso: 0, percentual: 50 })
})

test('informa o excesso quando passa da capacidade', () => {
  const r = resumir(100, [{ litros: 130, alizarol: 'Aprovado' }])
  expect(r).toMatchObject({ livre: 0, excesso: 30, percentual: 100 })
})

test('datas usam o dia do aparelho', () => {
  expect(dataLocal(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  expect(dataLocal(diasAtras(10, new Date(2026, 0, 5)))).toBe('2025-12-26')
  expect(dataBr('2026-01-05')).toBe('05/01/2026')
  expect(diaEMes('2026-12-05')).toEqual({ dia: '05', mes: 'dez' })
})

test('lê números digitados no padrão brasileiro', () => {
  expect(lerDecimal('12,5')).toBe(12.5)
  expect(lerDecimal('1.2.3')).toBeNull()
  expect(lerInteiro('850')).toBe(850)
  expect(lerInteiro('0')).toBeNull()
  expect(lerInteiro('12,5')).toBeNull()
})

test('quebra a temperatura em décimos', () => {
  expect(decimosDe('4°C')).toHaveLength(10)
  expect(decimosDe('4,5°C')).toEqual(decimosDe('4°C'))
  expect(decimosDe('18°C').at(-1)).toBe('18,9°C')
  expect(temperaturaInteira('12,3°C')).toBe('12°C')
  for (const t of ['', 'Maior que 18°C', 'Sem energia']) {
    expect(decimosDe(t)).toEqual([])
    expect(temperaturaInteira(t)).toBe(t)
  }
})
