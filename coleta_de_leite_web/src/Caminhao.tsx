import { useEffect, useId, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { alturaEm } from './leite'
import type { Palco } from './palco3d'
import { ALTURA, BOCAL, LARGURA, conduzir, superficieEm, type Viagem } from './viagem'

interface Props { percentual: number; excedido?: boolean; chave: string }
type Controle = ReturnType<typeof conduzir>

/** Quanto o caminhão gira ao arrastar o dedo. */
const GIRO_MAXIMO = 0.9
let sem3d = false

/** O caminhão da marca, com o tanque aberto para ver o leite. Só ilustra: os números vão em texto. */
export function Caminhao(props: Props) {
  const [desenho, setDesenho] = useState(sem3d)
  return desenho ? <Caminhao2D {...props} /> : <Caminhao3D {...props} aoFalhar={() => { sem3d = true; setDesenho(true) }} />
}

function Caminhao3D({ percentual, excedido = false, chave, aoFalhar }: Props & { aoFalhar: () => void }) {
  const raiz = useRef<HTMLDivElement>(null)
  const palco = useRef<Palco>(undefined)
  const controle = useRef<Controle>(undefined)
  const atual = useRef({ percentual, excedido, aoFalhar })
  const dedo = useRef({ giro: 0, inicio: 0, giroInicial: 0, ativo: false, arrastou: false })

  useEffect(() => {
    atual.current = { percentual, excedido, aoFalhar }
  })
  useEffect(() => { controle.current?.encherAte(percentual) }, [percentual])

  useEffect(() => {
    const el = raiz.current!
    let saiu = false
    let tamanho: ResizeObserver | undefined
    // Carrega à parte para não atrasar a abertura do app.
    import('./palco3d').then((m) => m.abrirPalco()).then((p) => {
      if (saiu) return
      palco.current = p
      el.append(p.canvas)
      p.ajustar(el.clientWidth, el.clientHeight)
      controle.current = conduzir(el, chave, atual.current.percentual, (v, dt) => {
        const d = dedo.current
        if (!d.ativo) d.giro *= Math.exp(-1.6 * dt)
        p.desenhar(v, dt, d.giro, atual.current.excedido)
      })
      tamanho = new ResizeObserver(() => { p.ajustar(el.clientWidth, el.clientHeight); controle.current?.acordar() })
      tamanho.observe(el)
    }).catch(() => { if (!saiu) atual.current.aoFalhar() })
    return () => {
      saiu = true
      tamanho?.disconnect()
      controle.current?.encerrar()
      controle.current = undefined
      if (palco.current?.canvas.parentNode === el) palco.current.canvas.remove()
    }
  }, [chave])

  const mexer = (e: PointerEvent, forca: number) => {
    const r = raiz.current!.getBoundingClientRect()
    const x = palco.current?.noTanque((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)
    if (x != null) controle.current?.tocar(x, forca)
  }
  const soltar = () => { dedo.current.ativo = false }
  return (
    <div ref={raiz} className="caminhao em-3d" aria-hidden draggable={false}
      onDragStart={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        dedo.current = { ...dedo.current, ativo: true, arrastou: false, inicio: e.clientX, giroInicial: dedo.current.giro }
        mexer(e, -95)
      }}
      onPointerMove={(e) => {
        const d = dedo.current
        if (!d.ativo) return
        const andou = e.clientX - d.inicio
        if (!d.arrastou && Math.abs(andou) > 8) { d.arrastou = true; e.currentTarget.setPointerCapture(e.pointerId) }
        if (!d.arrastou) return
        d.giro = Math.max(-GIRO_MAXIMO, Math.min(GIRO_MAXIMO, d.giroInicial + andou * 0.006))
        controle.current?.acordar()
      }}
      onPointerUp={soltar} onPointerCancel={soltar}
      // Arrastar gira; só o toque simples abre a rota.
      onClickCapture={(e: MouseEvent) => { if (dedo.current.arrastou) { e.preventDefault(); e.stopPropagation() } }} />
  )
}

const X = 16
const TOPO = 40
const PONTOS = 32
const RODAS = [52, 88, 224, 260, 356]

/** Repete a cada 400 unidades, para rolar sem emenda. */
const COLINAS = `M0 162${Array.from({ length: 81 }, (_, i) => {
  const a = (i / 40) * 2 * Math.PI
  return `L${i * 10} ${(74 - 16 * Math.sin(a) - 11 * Math.sin(2 * a + 1)).toFixed(1)}`
}).join('')}V162Z`

function superficie(altura: (x: number) => number) {
  const chao = TOPO + ALTURA
  let d = `M${X} ${chao + 4}`
  for (let i = 0; i <= PONTOS; i++) {
    const x = i / PONTOS
    d += `L${(X + x * LARGURA).toFixed(1)} ${(chao - altura(x)).toFixed(2)}`
  }
  return `${d}V${chao + 4}Z`
}

/** Desenho para aparelhos que não abrem 3D. */
function Caminhao2D({ percentual, excedido, chave }: Props) {
  const id = useId()
  const svg = useRef<SVGSVGElement>(null)
  const alvo = useRef(percentual)
  const controle = useRef<Controle>(undefined)

  useEffect(() => {
    alvo.current = percentual
    controle.current?.encherAte(percentual)
  }, [percentual])

  useEffect(() => {
    const raiz = svg.current!
    const parte = <T extends SVGElement>(nome: string) => raiz.querySelector<T>(`[data-p="${nome}"]`)!
    const frente = parte('frente'), fundo = parte('fundo'), jato = parte('jato'), corpo = parte('corpo')
    const estrada = parte('estrada'), colinas = parte('colinas'), postes = parte('postes')
    const rodas = [...raiz.querySelectorAll<SVGElement>('[data-p="roda"]')]
    const gotas = [...raiz.querySelectorAll<SVGElement>('[data-p="gota"]')]

    const desenhar = (v: Viagem) => {
      const { distancia, relogio } = v
      const base = (ALTURA * v.nivel) / 100
      const folga = Math.min(1, v.nivel / 25, (104 - v.nivel) / 20)
      frente.setAttribute('d', superficie((x) => superficieEm(v, x)))
      // A borda de trás do tanque, vista um pouco acima, dá profundidade ao líquido.
      fundo.setAttribute('d', superficie((x) => base + (5 - alturaEm(v.leite, x) * 0.45 + Math.sin(x * 18 + relogio * 4) * v.velocidade) * folga))
      corpo.setAttribute('transform', `translate(0 ${v.solavanco.toFixed(2)})`)
      rodas.forEach((r) => r.setAttribute('transform', `rotate(${((distancia / 17) * 57.3 % 360).toFixed(1)})`))
      estrada.setAttribute('transform', `translate(${(-distancia % 60).toFixed(1)} 0)`)
      postes.setAttribute('transform', `translate(${(-(distancia * 0.45) % 130).toFixed(1)} 0)`)
      colinas.setAttribute('transform', `translate(${(-(distancia * 0.12) % 400).toFixed(1)} 0)`)
      const largura = 7 + Math.sin(relogio * 31) * 0.9
      const cx = X + LARGURA * BOCAL
      jato.setAttribute('d', `M${cx - 5} 0L${cx - largura / 2} ${TOPO + ALTURA - base + 6}h${largura}L${cx + 5} 0Z`)
      jato.setAttribute('opacity', v.enchendo ? '1' : '0')
      v.gotas.forEach((g, i) => {
        gotas[i].setAttribute('opacity', g.viva ? '1' : '0')
        gotas[i].setAttribute('transform', `translate(${(X + g.x * LARGURA).toFixed(1)} ${(TOPO + ALTURA - g.y).toFixed(1)})`)
      })
    }

    controle.current = conduzir(raiz, chave, alvo.current, desenhar)
    return () => { controle.current?.encerrar(); controle.current = undefined }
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
