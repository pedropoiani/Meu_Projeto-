import { useId } from 'react'

const TOPO = 40
const ALTURA = 84

/** O caminhão da marca, com o tanque aberto para ver o nível do leite. Só ilustra: os números vão em texto. */
export function Caminhao({ percentual, excedido }: { percentual: number; excedido?: boolean }) {
  const id = useId()
  const nivel = ALTURA * (1 - percentual / 100)
  return (
    <svg className="caminhao" viewBox="0 0 400 161" aria-hidden>
      <defs><clipPath id={id}><rect x="16" y={TOPO} width="248" height={ALTURA} rx="40" /></clipPath></defs>
      {/* tampas de inspeção */}
      <path d="M58 40v-8h28v8M126 40v-8h28v8M194 40v-8h28v8" fill="#c9d3e6" />
      <rect x="16" y={TOPO} width="248" height={ALTURA} rx="40" fill="#0b1f57" />
      <g clipPath={`url(#${id})`}>
        <g className="leite" style={{ transform: `translateY(${TOPO + nivel}px)` }}>
          <path d="M0 4q17.5-8 35 0t35 0 35 0 35 0 35 0 35 0 35 0 35 0V96H0z" fill="#fff" />
        </g>
        <path d="M98 40v84M182 40v84" stroke="#0b1f57" strokeWidth="2.5" opacity=".28" />
      </g>
      <rect x="16" y={TOPO} width="248" height={ALTURA} rx="40" fill="none" stroke={excedido ? '#ffc933' : '#c9d3e6'} strokeWidth="6" />
      {/* chassi */}
      <path d="M26 127h352v9H26z" fill="#07143a" />
      {/* escapamento, cabine, capô e grade */}
      <path d="M277 24h7v102h-7z" fill="#c9d3e6" />
      <path d="M288 48q0-8 8-8h32q7 0 9 7l9 31h34q9 0 9 9v41H288z" fill="#c4161c" />
      <path d="M305 53h20q4 0 5 4l6 21h-31z" fill="#cfe0ff" />
      <path d="M288 100h101v7H288z" fill="#fff" />
      <path d="M377 82h7q6 0 6 7v33h-13z" fill="#c9d3e6" />
      <path d="M366 128h30v8h-30z" fill="#c9d3e6" />
      <circle cx="371" cy="93" r="4.5" fill="#ffc933" />
      {[52, 88, 224, 260, 356].map((x) => (
        <g key={x}>
          <circle cx={x} cy="144" r="17" fill="#07143a" />
          <circle cx={x} cy="144" r="8" fill="#c9d3e6" />
          <circle cx={x} cy="144" r="3" fill="#07143a" />
        </g>
      ))}
    </svg>
  )
}
