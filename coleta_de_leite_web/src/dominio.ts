import type { Timestamp } from 'firebase/firestore'

export const TIPOS_ROTA = ['Rota Normal', 'Rota Extra', 'Rota Socorro'] as const
export const ALIZAROL = ['Aprovado', 'Não Aprovado'] as const
export const TEMPERATURAS = [
  ...Array.from({ length: 18 }, (_, i) => `${i + 1}°C`),
  'Maior que 18°C',
  'Sem energia',
]

/** '4,5°C' -> '4°C': o botão inteiro que corresponde à temperatura. */
export const temperaturaInteira = (t: string) => t.replace(/,\d/, '')

/** De '4°C' a '4,9°C' para qualquer temperatura de 4 graus; vazio quando não há número a quebrar. */
export function decimosDe(t: string) {
  const grau = /^(\d+)(,\d)?°C$/.exec(t)?.[1]
  return grau ? Array.from({ length: 10 }, (_, i) => (i ? `${grau},${i}°C` : `${grau}°C`)) : []
}

export interface Usuario {
  id: string
  nome: string
  email: string
  matricula: string
  papel: 'admin' | 'motorista'
  ativo: boolean
}

export interface Rota {
  id: string
  motoristaId: string
  nome: string
  tipo: (typeof TIPOS_ROTA)[number]
  capacidade: number
  /** AAAA-MM-DD, no horário do aparelho */
  data: string
  criadoEm: Timestamp
}

export interface Coleta {
  id: string
  motoristaId: string
  rotaId: string
  produtor: string
  litros: number
  medida: number
  temperatura: string
  alizarol: (typeof ALIZAROL)[number]
  amostra: string
  compartimento: string
  observacao: string
  retificado: boolean
  coletadoEm: Timestamp
}

/** Leite não aprovado no alizarol fica registrado, mas não entra no caminhão. */
export function resumir(capacidade: number, coletas: Pick<Coleta, 'litros' | 'alizarol'>[]) {
  const aprovadas = coletas.filter((c) => c.alizarol === 'Aprovado')
  const litros = aprovadas.reduce((soma, c) => soma + c.litros, 0)
  const livre = capacidade - litros
  return {
    litros,
    produtores: aprovadas.length,
    livre: Math.max(livre, 0),
    excesso: Math.max(-livre, 0),
    percentual: capacidade > 0 ? Math.min((litros / capacidade) * 100, 100) : 0,
  }
}

const dois = (n: number) => String(n).padStart(2, '0')

export function dataLocal(d = new Date()) {
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`
}

export function diasAtras(dias: number, hoje = new Date()) {
  return new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - dias)
}

/** Evita new Date('AAAA-MM-DD'), que lê a data em UTC e volta um dia no Brasil. */
export const dataBr = (iso: string) => iso.split('-').reverse().join('/')

export const numero = (n: number) => n.toLocaleString('pt-BR')

/** Ex.: { dia: '05', mes: 'jan' } */
export function diaEMes(iso: string) {
  const [, mes, dia] = iso.split('-')
  return { dia, mes: 'jan fev mar abr mai jun jul ago set out nov dez'.split(' ')[Number(mes) - 1] }
}

/** Aceita vírgula ou ponto como separador decimal. */
export function lerDecimal(texto: string) {
  const t = texto.trim().replace(',', '.')
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null
}

export function lerInteiro(texto: string) {
  const n = /^\d{1,5}$/.test(texto.trim()) ? Number(texto) : 0
  return n > 0 ? n : null
}
