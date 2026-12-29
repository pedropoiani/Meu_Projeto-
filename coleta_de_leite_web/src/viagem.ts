import { agitacao, alturaEm, criarLeite, mover, tocar, type Leite } from './leite'

/** Altura do tanque e comprimento, na unidade do desenho. */
export const ALTURA = 84
export const LARGURA = 248
export const BOCAL = 0.504 // tampa do meio, onde o leite entra
/** Depois disso o caminhão encosta: animação parada não gasta bateria. */
const SEGUNDOS_RODANDO = 25
const GOTAS = 8

/** Último nível mostrado de cada rota, para o leite subir a partir dele quando entra uma coleta. */
const niveis = new Map<string, number>()

const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** x vai de 0 (traseira) a 1 (frente); y é a altura a partir do fundo do tanque. */
export interface Gota { x: number; y: number; vx: number; vy: number; viva: boolean }

export interface Viagem {
  leite: Leite; nivel: number; relogio: number; velocidade: number; distancia: number
  solavanco: number; enchendo: boolean; gotas: Gota[]
}

/** Altura da superfície do leite em x, a partir do fundo do tanque. */
export function superficieEm(v: Viagem, x: number) {
  // Perto de vazio ou de cheio a onda diminui, para não mostrar leite que não existe.
  const folga = Math.min(1, v.nivel / 25, (104 - v.nivel) / 20)
  return (ALTURA * v.nivel) / 100 + (alturaEm(v.leite, x) + Math.sin(x * 26 - v.relogio * 6) * v.velocidade) * folga
}

/** Move o caminhão e o leite e chama `desenhar` a cada quadro, só enquanto `raiz` está na tela. */
export function conduzir(raiz: Element, chave: string, percentual: number, desenhar: (v: Viagem, dt: number) => void) {
  const v: Viagem = {
    leite: criarLeite(), nivel: niveis.get(chave) ?? 0, relogio: 0, velocidade: 0, distancia: 0, solavanco: 0, enchendo: false,
    gotas: Array.from({ length: GOTAS }, () => ({ x: 0, y: 0, vx: 0, vy: 0, viva: false })),
  }
  let alvo = percentual
  let quadro = 0, antes = 0, parar = SEGUNDOS_RODANDO, proximo = 1, celular = 0, visivel = true

  const alturaDoLeite = (x: number) => (ALTURA * v.nivel) / 100 + alturaEm(v.leite, x)
  const respingar = (x: number, quantas: number) => {
    if (v.nivel < 3 || v.nivel > 92) return
    for (const g of v.gotas.filter((g) => !g.viva).slice(0, quantas)) {
      Object.assign(g, { viva: true, x, y: alturaDoLeite(x) + 2, vx: ((Math.random() - 0.5) * 80) / LARGURA, vy: 45 + Math.random() * 50 })
    }
  }
  const moverGotas = (dt: number) => {
    for (const g of v.gotas) {
      if (!g.viva) continue
      g.vy -= 210 * dt
      g.x += g.vx * dt
      g.y += g.vy * dt
      if (g.vy < 0 && g.y < alturaDoLeite(g.x)) {
        g.viva = false
        tocar(v.leite, g.x, -7)
      }
    }
  }

  const passo = (agora: number) => {
    const dt = Math.min((agora - antes) / 1000 || 0, 0.05)
    antes = agora
    v.relogio += dt

    const falta = alvo - v.nivel
    v.enchendo = falta > 0.4
    v.nivel += Math.sign(falta) * Math.min(Math.abs(falta), Math.max(Math.abs(falta) * 2.2, 6) * dt)
    niveis.set(chave, v.nivel)
    if (v.enchendo) {
      // O jato bate na superfície e espalha ondas a partir do bocal.
      parar = v.relogio + SEGUNDOS_RODANDO
      tocar(v.leite, BOCAL, (Math.random() - 0.62) * 900 * dt)
      if (Math.random() < dt * 14) respingar(BOCAL, 1)
    }

    // Só anda com o tanque servido; acelera, roda com pequenas variações e freia no fim.
    const desejada = v.enchendo || v.relogio > parar || alvo <= 0 ? 0 : 1 + 0.32 * Math.sin(v.relogio * 1.7)
    const mudanca = Math.max(-1.1 * dt, Math.min(0.75 * dt, desejada - v.velocidade))
    v.velocidade += mudanca
    v.distancia += v.velocidade * 95 * dt
    proximo -= dt * v.velocidade
    if (proximo < 0) {
      proximo = 0.5 + Math.random() * 1.3
      v.solavanco = 1.6
      tocar(v.leite, Math.random(), 26 + Math.random() * 30)
    }
    v.solavanco *= Math.exp(-7 * dt)

    moverGotas(dt)
    mover(v.leite, dt, (dt ? mudanca / dt : 0) * 21 - celular)
    desenhar(v, dt)
    const quieto = v.relogio > parar && v.velocidade < 0.001 && !v.enchendo && Math.abs(falta) < 0.01 && agitacao(v.leite) < 0.08 + Math.abs(celular)
    quadro = visivel && !quieto ? requestAnimationFrame(passo) : 0
  }

  const acordar = () => {
    if (semMovimento()) {
      v.nivel = alvo
      niveis.set(chave, v.nivel)
      return desenhar(v, 0)
    }
    parar = v.relogio + SEGUNDOS_RODANDO
    if (!quadro && visivel) { antes = performance.now(); quadro = requestAnimationFrame(passo) }
  }

  // Fora da tela, para.
  const observador = new IntersectionObserver(([e]) => {
    const voltou = e.isIntersecting && !visivel
    visivel = e.isIntersecting
    if (voltou) acordar()
  })
  observador.observe(raiz)
  // Onde o aparelho libera o sensor sem pedir permissão (Android), o leite acompanha a inclinação.
  const inclinar = (e: DeviceOrientationEvent) => { celular = Math.max(-12, Math.min(12, (e.gamma ?? 0) * 0.4)) }
  addEventListener('deviceorientation', inclinar)

  desenhar(v, 0)
  acordar()
  return {
    acordar,
    encherAte: (p: number) => { alvo = p; acordar() },
    tocar: (x: number, forca: number) => {
      if (semMovimento()) return
      tocar(v.leite, x, forca)
      if (forca < -50) respingar(x, 4)
      acordar()
    },
    encerrar: () => {
      cancelAnimationFrame(quadro)
      observador.disconnect()
      removeEventListener('deviceorientation', inclinar)
    },
  }
}
