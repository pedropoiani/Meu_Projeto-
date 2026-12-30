/**
 * Balanço do leite no tanque: soma de ondas estacionárias, cada uma um oscilador amortecido.
 * Alturas em unidades do desenho; positivo é para cima. Como cada onda tem média zero, o balanço
 * nunca muda o volume mostrado.
 */
const MODOS = 6
const OMEGA = 5

export interface Leite { altura: number[]; velocidade: number[] }

export const criarLeite = (): Leite => ({ altura: Array(MODOS).fill(0), velocidade: Array(MODOS).fill(0) })

/** inclinacao: altura que o lado esquerdo (traseira) tende a ganhar com a aceleração ou o celular inclinado. */
export function mover(l: Leite, dt: number, inclinacao: number) {
  // Passos curtos mantêm a conta estável mesmo se o aparelho engasgar.
  const passos = Math.max(1, Math.ceil(dt / 0.012))
  const h = dt / passos
  for (let p = 0; p < passos; p++) {
    for (let i = 0; i < MODOS; i++) {
      const n = i + 1
      const alvo = n === 1 ? inclinacao : 0
      const forca = -(OMEGA ** 2) * n * (l.altura[i] - alvo) - (0.9 + 0.7 * n) * l.velocidade[i]
      l.velocidade[i] += forca * h
      l.altura[i] += l.velocidade[i] * h
    }
  }
}

/** Empurra a superfície no ponto x (0 = traseira, 1 = frente). */
export function tocar(l: Leite, x: number, forca: number) {
  for (let i = 0; i < MODOS; i++) l.velocidade[i] += (forca * Math.cos((i + 1) * Math.PI * x)) / (1 + i * 0.35)
}

export function alturaEm(l: Leite, x: number) {
  let y = 0
  for (let i = 0; i < MODOS; i++) y += l.altura[i] * Math.cos((i + 1) * Math.PI * x)
  return y
}

export const agitacao = (l: Leite) =>
  l.altura.reduce((s, a) => s + Math.abs(a), 0) + l.velocidade.reduce((s, v) => s + Math.abs(v), 0) / OMEGA
