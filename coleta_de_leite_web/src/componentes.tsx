import { signOut } from 'firebase/auth'
import { useEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { limparErroDeEnvio, ouvirEnvios } from './dados'
import { numero, resumir, type Coleta } from './dominio'
import { auth } from './firebase'
import { useDadosMotorista, useOnline } from './sessao'

export function useEnvios() {
  const [estado, setEstado] = useState({ enviando: false, erro: '' })
  useEffect(() => ouvirEnvios(setEstado), [])
  return estado
}

/** Diz sempre ao motorista onde estão os dados: só no aparelho ou já no servidor. */
export function BarraDeEnvio() {
  const online = useOnline()
  const { enviando, erro } = useEnvios()
  const { rotas, coletas } = useDadosMotorista()
  const pendentes = [...rotas, ...coletas].filter((i) => i.pendente).length
  const quantos = pendentes === 1 ? '1 registro' : pendentes ? `${pendentes} registros` : 'Alterações'
  let texto = ''
  if (!online) texto = enviando ? `Sem internet. ${quantos} aguardando envio.` : 'Sem internet. Você pode continuar registrando.'
  else if (enviando) texto = `Enviando: ${quantos.toLowerCase()}.`
  return (
    <>
      <div role="status">{texto && <p className="barra-envio">{texto}</p>}</div>
      {erro && (
        <div role="alert" className="barra-erro">
          <span>{erro}</span>
          <button onClick={limparErroDeEnvio}>Fechar</button>
        </div>
      )}
    </>
  )
}

export function AvisoDeAtualizacao() {
  const { needRefresh: [ha], updateServiceWorker } = useRegisterSW()
  if (!ha) return null
  return (
    <div className="atualizacao" role="status">
      <span>Há uma nova versão do app.</span>
      <button onClick={() => updateServiceWorker(true)}>Atualizar</button>
    </div>
  )
}

export function useTitulo(titulo: string) {
  useEffect(() => { document.title = `${titulo} | Coleta de Leite` }, [titulo])
}

export function Voltar({ para }: { para: string }) {
  return (
    <Link to={para} className="voltar" aria-label="Voltar">
      <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </Link>
  )
}

export function Topo({ titulo, voltar, acoes }: { titulo: string; voltar?: string; acoes?: ReactNode }) {
  useTitulo(titulo)
  return (
    <header className="topo">
      <div className="topo-linha">
        {voltar ? <Voltar para={voltar} /> : <img src="/icone-192.png" alt="" width="44" height="44" />}
        {acoes}
      </div>
      <h1>{titulo}</h1>
    </header>
  )
}

export function BotaoSair() {
  const online = useOnline()
  const { enviando } = useEnvios()
  const [aberto, setAberto] = useState(false)
  const sair = () => void signOut(auth)
  return (
    <>
      <button className="link-topo" onClick={() => (online && !enviando ? sair() : setAberto(true))}>Sair</button>
      {aberto && (
        <Confirmar
          titulo={enviando ? 'Há registros que ainda não foram enviados' : 'Você está sem internet'}
          texto={enviando
            ? 'Eles ficam neste aparelho e só serão enviados quando você entrar de novo com esta conta, o que exige internet.'
            : 'Para entrar de novo será preciso ter sinal.'}
          acao="Sair mesmo assim" perigo
          aoConfirmar={sair} aoFechar={() => setAberto(false)}
        />
      )}
    </>
  )
}

export function Confirmar(p: {
  titulo: string; texto: string; acao: string; perigo?: boolean
  aoConfirmar: () => void; aoFechar: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} onClose={p.aoFechar}>
      <h2>{p.titulo}</h2>
      <p>{p.texto}</p>
      <div className="acoes">
        <button className="botao secundario" autoFocus onClick={() => ref.current?.close()}>Cancelar</button>
        <button className={`botao ${p.perigo ? 'perigo' : ''}`} onClick={() => { ref.current?.close(); p.aoConfirmar() }}>{p.acao}</button>
      </div>
    </dialog>
  )
}

export function Campo({ rotulo, erro, dica, unidade, ...props }: { rotulo: string; erro?: string; dica?: string; unidade?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId()
  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      <div className="entrada">
        <input id={id} {...props} aria-invalid={!!erro} aria-describedby={erro || dica ? `${id}-d` : undefined} />
        {unidade && <span aria-hidden>{unidade}</span>}
      </div>
      {(erro || dica) && <p id={`${id}-d`} className={erro ? 'erro' : 'dica'}>{erro || dica}</p>}
    </div>
  )
}

/** Escolha única com botões grandes, para acertar com um toque. */
export function Opcoes({ rotulo, erro, opcoes, valor, mudar, className = '' }: {
  rotulo: string; erro?: string; valor: string; mudar: (v: string) => void; className?: string
  opcoes: readonly (string | { valor: string; texto: string; classe?: string })[]
}) {
  const id = useId()
  return (
    <fieldset className={`opcoes ${className}`} aria-describedby={erro ? `${id}-d` : undefined}>
      <legend>{rotulo}</legend>
      <div>
        {opcoes.map((o) => {
          const { valor: v, texto, classe } = typeof o === 'string' ? { valor: o, texto: o, classe: '' } : o
          return (
            <label key={v} className={classe}>
              <input type="radio" name={id} value={v} checked={valor === v} aria-invalid={!!erro} onChange={() => mudar(v)} />
              <span>{texto}</span>
            </label>
          )
        })}
      </div>
      {erro && <p id={`${id}-d`} className="erro">{erro}</p>}
    </fieldset>
  )
}

/** Quanto do caminhão já está ocupado, em uma linha. Usado nas listas. */
export function Carga({ capacidade, coletas }: { capacidade: number; coletas: Coleta[] }) {
  const r = resumir(capacidade, coletas)
  return (
    <div className={`carga ${r.excesso ? 'excedida' : ''}`} role="img"
      aria-label={`${numero(r.litros)} de ${numero(capacidade)} litros`}>
      <span style={{ width: `${r.percentual}%` }} />
    </div>
  )
}

/** Números da carga ao lado do caminhão. */
export function ResumoDaCarga({ capacidade, coletas }: { capacidade: number; coletas: Coleta[] }) {
  const r = resumir(capacidade, coletas)
  return (
    <div className="resumo">
      <p className="litros">{numero(r.litros)} L</p>
      {r.excesso
        ? <p className="excesso">{numero(r.excesso)} L acima da capacidade</p>
        : <p>{numero(r.livre)} L livres</p>}
    </div>
  )
}

const NuvemPendente = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 9.6 4.25 4.25 0 0 0 7 18zM12 16V9.5m-2.7 2.7L12 9.5l2.7 2.7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
)
export const Pendente = () => <span className="selo pendente"><NuvemPendente />Aguardando envio</span>
export const Carregando = () => <p className="vazio">Carregando…</p>
export const Erro = ({ children }: { children: ReactNode }) => children ? <p className="erro-geral" role="alert">{children}</p> : null
