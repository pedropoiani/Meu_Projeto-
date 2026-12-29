import { useEffect, useId, useRef, type PointerEvent } from 'react'
import { agitacao, alturaEm, criarLeite, mover, tocar } from './leite'

const X = 16
const LARGURA = 248
const TOPO = 40
const ALTURA = 84
const PONTOS = 32
const BOCAL = 0.504 // tampa do meio, onde o leite entra
const RODAS = [52, 88, 224, 260, 356]
/** Depois disso o caminhão encosta: animação parada não gasta bateria. */
const SEGUNDOS_RODANDO = 25

/** Repete a cada 400 unidades, para rolar sem emenda. */
const COLINAS = `M0 162${Array.from({ length: 81 }, (_, i) => {
  const a = (i / 40) * 2 * Math.PI
  return `L${i * 10} ${(74 - 16 * Math.sin(a) - 11 * Math.sin(2 * a + 1)).toFixed(1)}`
}).join('')}V162Z`

/** Último nível mostrado de cada rota, para o leite subir a partir dele quando entra uma coleta. */
const niveis = new Map<string, number>()

const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches

function superficie(nivel: number, altura: (x: number) => number) {
  const base = TOPO + ALTURA * (1 - nivel / 100)
  // Perto de vazio ou de cheio a onda diminui, para não mostrar leite que não existe.
  const folga = Math.min(1, nivel / 25, (104 - nivel) / 20)
  let d = `M${X} ${TOPO + ALTURA + 4}`
  for (let i = 0; i <= PONTOS; i++) {
    const x = i / PONTOS
    d += `L${(X + x * LARGURA).toFixed(1)} ${(base - altura(x) * folga).toFixed(2)}`
  }
  return `${d}V${TOPO + ALTURA + 4}Z`
}

/** O caminhão da marca, com o tanque aberto para ver o leite. Só ilustra: os números vão em texto. */
export function Caminhao({ percentual, excedido, chave }: { percentual: number; excedido?: boolean; chave: string }) {
  const id = useId()
  const svg = useRef<SVGSVGElement>(null)
  const alvo = useRef(percentual)
  const controle = useRef<{ acordar: () => void; tocar: (x: number, forca: number) => void }>(undefined)

  useEffect(() => {
    alvo.current = percentual
    controle.current?.acordar()
  }, [percentual])

  useEffect(() => {
    const raiz = svg.current!
    const parte = <T extends SVGElement>(nome: string) => raiz.querySelector<T>(`[data-p="${nome}"]`)!
    const frente = parte('frente'), fundo = parte('fundo'), jato = parte('jato'), corpo = parte('corpo')
    const estrada = parte('estrada'), colinas = parte('colinas'), postes = parte('postes')
    const rodas = [...raiz.querySelectorAll<SVGElement>('[data-p="roda"]')]

    const leite = criarLeite()
    let nivel = niveis.get(chave) ?? 0
    let quadro = 0, antes = 0, relogio = 0, parar = SEGUNDOS_RODANDO
    let velocidade = 0, distancia = 0, solavanco = 0, proximo = 1, celular = 0, visivel = true

    const gotas = [...raiz.querySelectorAll<SVGElement>('[data-p="gota"]')].map((el) => ({ el, x: 0, y: 0, vx: 0, vy: 0, viva: false }))
    const alturaDoLeite = (x: number) => TOPO + ALTURA * (1 - nivel / 100) - alturaEm(leite, x)
    const respingar = (x: number, quantas: number) => {
      if (nivel < 3 || nivel > 92) return
      for (const g of gotas.filter((g) => !g.viva).slice(0, quantas)) {
        Object.assign(g, { viva: true, x: X + x * LARGURA, y: alturaDoLeite(x) - 2, vx: (Math.random() - 0.5) * 80, vy: -45 - Math.random() * 50 })
      }
    }
    const moverGotas = (dt: number) => {
      for (const g of gotas) {
        if (g.viva) {
          g.vy += 210 * dt
          g.x += g.vx * dt
          g.y += g.vy * dt
          const x = (g.x - X) / LARGURA
          if (g.vy > 0 && g.y > alturaDoLeite(x)) {
            g.viva = false
            tocar(leite, x, -7)
          }
        }
        g.el.setAttribute('opacity', g.viva ? '1' : '0')
        g.el.setAttribute('transform', `translate(${g.x.toFixed(1)} ${g.y.toFixed(1)})`)
      }
    }

    const desenhar = () => {
      const onda = (x: number) => alturaEm(leite, x) + Math.sin(x * 26 - relogio * 6) * velocidade
      frente.setAttribute('d', superficie(nivel, onda))
      // A borda de trás do tanque, vista um pouco acima, dá profundidade ao líquido.
      fundo.setAttribute('d', superficie(nivel, (x) => 5 - alturaEm(leite, x) * 0.45 + Math.sin(x * 18 + relogio * 4) * velocidade))
      corpo.setAttribute('transform', `translate(0 ${solavanco.toFixed(2)})`)
      rodas.forEach((r) => r.setAttribute('transform', `rotate(${((distancia / 17) * 57.3 % 360).toFixed(1)})`))
      estrada.setAttribute('transform', `translate(${(-distancia % 60).toFixed(1)} 0)`)
      postes.setAttribute('transform', `translate(${(-(distancia * 0.45) % 130).toFixed(1)} 0)`)
      colinas.setAttribute('transform', `translate(${(-(distancia * 0.12) % 400).toFixed(1)} 0)`)
    }

    const passo = (agora: number) => {
      const dt = Math.min((agora - antes) / 1000 || 0, 0.05)
      antes = agora
      relogio += dt

      const falta = alvo.current - nivel
      const enchendo = falta > 0.4
      nivel += Math.sign(falta) * Math.min(Math.abs(falta), Math.max(Math.abs(falta) * 2.2, 6) * dt)
      niveis.set(chave, nivel)
      if (enchendo) {
        // O jato bate na superfície e espalha ondas a partir do bocal.
        parar = relogio + SEGUNDOS_RODANDO
        tocar(leite, BOCAL, (Math.random() - 0.62) * 900 * dt)
        if (Math.random() < dt * 14) respingar(BOCAL, 1)
        const y = TOPO + ALTURA * (1 - nivel / 100)
        const largura = 7 + Math.sin(relogio * 31) * 0.9
        const cx = X + LARGURA * BOCAL
        jato.setAttribute('d', `M${cx - 5} 0L${cx - largura / 2} ${y + 6}h${largura}L${cx + 5} 0Z`)
      }
      jato.setAttribute('opacity', enchendo ? '1' : '0')

      // Só anda com o tanque servido; acelera, roda com pequenas variações e freia no fim.
      const desejada = enchendo || relogio > parar || alvo.current <= 0 ? 0 : 1 + 0.32 * Math.sin(relogio * 1.7)
      const mudanca = Math.max(-1.1 * dt, Math.min(0.75 * dt, desejada - velocidade))
      velocidade += mudanca
      distancia += velocidade * 95 * dt
      proximo -= dt * velocidade
      if (proximo < 0) {
        proximo = 0.5 + Math.random() * 1.3
        solavanco = 1.6
        tocar(leite, Math.random(), 26 + Math.random() * 30)
      }
      solavanco *= Math.exp(-7 * dt)

      moverGotas(dt)
      mover(leite, dt, (dt ? mudanca / dt : 0) * 21 - celular)
      desenhar()
      const quieto = relogio > parar && velocidade < 0.001 && !enchendo && Math.abs(falta) < 0.01 && agitacao(leite) < 0.08 + Math.abs(celular)
      quadro = visivel && !quieto ? requestAnimationFrame(passo) : 0
    }

    const acordar = () => {
      if (semMovimento()) {
        nivel = alvo.current
        niveis.set(chave, nivel)
        return desenhar()
      }
      parar = relogio + SEGUNDOS_RODANDO
      if (!quadro && visivel) { antes = performance.now(); quadro = requestAnimationFrame(passo) }
    }
    controle.current = {
      acordar,
      tocar: (x, forca) => {
        if (semMovimento()) return
        tocar(leite, x, forca)
        if (forca < -50) respingar(x, 4)
        acordar()
      },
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

    desenhar()
    acordar()
    return () => {
      cancelAnimationFrame(quadro)
      observador.disconnect()
      removeEventListener('deviceorientation', inclinar)
      controle.current = undefined
    }
  }, [chave])

  const mexer = (forca: number) => (e: PointerEvent) => {
    const r = svg.current!.getBoundingClientRect()
    const x = (((e.clientX - r.left) / r.width) * 400 - X) / LARGURA
    if (x >= 0 && x <= 1) controle.current?.tocar(x, forca)
  }

  return (
    <svg ref={svg} className="caminhao" viewBox="0 0 400 172" aria-hidden
      onPointerDown={mexer(-95)} onPointerMove={(e) => { if (e.pointerType === 'mouse') mexer(-Math.min(Math.abs(e.movementX), 12))(e) }}>
      <defs>
        <clipPath id={`${id}t`}><rect x={X} y={TOPO} width={LARGURA} height={ALTURA} rx="40" /></clipPath>
        <linearGradient id={`${id}l`} x1="0" y1="0" x2="0" y2="1"><stop offset=".45" stopColor="#fff" /><stop offset="1" stopColor="#cfdcf8" /></linearGradient>
        <linearGradient id={`${id}i`} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#fff" /><stop offset=".5" stopColor="#a9b8d8" /><stop offset="1" stopColor="#dfe7f7" /></linearGradient>
        <linearGradient id={`${id}c`} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#e3262c" /><stop offset="1" stopColor="#a80f15" /></linearGradient>
        <linearGradient id={`${id}f`}><stop stopColor="#fff" stopOpacity="0" /><stop offset=".12" stopColor="#fff" /><stop offset=".88" stopColor="#fff" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
        <mask id={`${id}m`}><rect width="400" height="172" fill={`url(#${id}f)`} /></mask>
      </defs>

      {/* paisagem, sumindo nas bordas */}
      <g mask={`url(#${id}m)`}>
        <g data-p="colinas" fill="#2650bb">
          <path d={COLINAS} />
        </g>
        <g data-p="postes" stroke="#4a6cc6" strokeWidth="3" fill="none">
          {[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${i * 130 + 20} 162v-34m0 8h130m-130 11h130`} />)}
        </g>
        <path d="M0 161h400v11H0z" fill="#0b1f57" />
        <path data-p="estrada" d="M0 167h480" stroke="#8fa6e0" strokeWidth="2.5" strokeDasharray="30 30" />
      </g>

      <ellipse cx="206" cy="162" rx="184" ry="4" fill="#050e2b" opacity=".6" />
      <g data-p="corpo">
        <path data-p="jato" opacity="0" fill="#fff" />
        <path d="M58 40v-8h28v8M127 40v-8h8v8M147 40v-8h8v8M194 40v-8h28v8" fill="#a9b8d8" />
        <rect x={X} y={TOPO} width={LARGURA} height={ALTURA} rx="40" fill="#0b1f57" />
        <g clipPath={`url(#${id}t)`}>
          <path data-p="fundo" fill="#a9bdeb" />
          <path data-p="frente" fill={`url(#${id}l)`} />
          {[3.2, 2.4, 2.8, 2, 3, 2.2, 2.6, 1.9].map((raio, i) => <circle key={i} data-p="gota" r={raio} fill="#fff" opacity="0" />)}
          <path d="M98 40v84M182 40v84" stroke="#0b1f57" strokeWidth="2.5" opacity=".16" />
          <path d="M44 53h178" stroke="#fff" strokeWidth="7" strokeLinecap="round" opacity=".22" />
        </g>
        <rect x={X} y={TOPO} width={LARGURA} height={ALTURA} rx="40" fill="none" stroke={excedido ? '#ffc933' : `url(#${id}i)`} strokeWidth="6" />
        <path d="M26 127h352v9H26z" fill="#07143a" />
        <path d="M277 24h7v102h-7z" fill={`url(#${id}i)`} />
        <path d="M288 48q0-8 8-8h32q7 0 9 7l9 31h34q9 0 9 9v41H288z" fill={`url(#${id}c)`} />
        <path d="M305 53h20q4 0 5 4l6 21h-31z" fill="#cfe0ff" />
        <path d="M312 53h8l-10 25h-5v-8z" fill="#fff" opacity=".6" />
        <path d="M288 100h101v7H288z" fill="#fff" />
        <path d="M377 82h7q6 0 6 7v33h-13z" fill={`url(#${id}i)`} />
        <path d="M366 128h30v8h-30z" fill="#c9d3e6" />
        <circle cx="371" cy="93" r="4.5" fill="#ffc933" />
      </g>
      {RODAS.map((x) => (
        <g key={x} transform={`translate(${x} 144)`}>
          <circle r="17" fill="#07143a" />
          <g data-p="roda">
            <circle r="9" fill="#c9d3e6" />
            {[0, 72, 144, 216, 288].map((a) => <circle key={a} cy="-5.6" r="1.7" fill="#07143a" transform={`rotate(${a})`} />)}
            <circle r="2" fill="#07143a" />
          </g>
        </g>
      ))}
    </svg>
  )
}
