import { signOut } from 'firebase/auth'
import { useEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'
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

export function Topo({ titulo, voltar, acoes }: { titulo: string; voltar?: string; acoes?: ReactNode }) {
  useEffect(() => { document.title = `${titulo} | Coleta de Leite` }, [titulo])
  return (
    <header className="topo">
      {voltar && (
        <Link to={voltar} className="voltar" aria-label="Voltar">
          <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </Link>
      )}
      <h1>{titulo}</h1>
      {acoes}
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

export function Campo({ rotulo, erro, dica, ...props }: { rotulo: string; erro?: string; dica?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId()
  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      <input id={id} {...props} aria-invalid={!!erro} aria-describedby={erro || dica ? `${id}-d` : undefined} />
      {(erro || dica) && <p id={`${id}-d`} className={erro ? 'erro' : 'dica'}>{erro || dica}</p>}
    </div>
  )
}

export function Escolha({ rotulo, erro, opcoes, ...props }: { rotulo: string; erro?: string; opcoes: readonly string[] } & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId()
  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      <select id={id} {...props} aria-invalid={!!erro} aria-describedby={erro ? `${id}-d` : undefined}>
        <option value="" disabled>Escolha</option>
        {opcoes.map((o) => <option key={o}>{o}</option>)}
      </select>
      {erro && <p id={`${id}-d`} className="erro">{erro}</p>}
    </div>
  )
}

/** O tanque do caminhão, enchendo conforme o leite aprovado entra. */
export function Tanque({ capacidade, coletas, grande }: { capacidade: number; coletas: Coleta[]; grande?: boolean }) {
  const r = resumir(capacidade, coletas)
  const livre = r.excesso
    ? `${numero(r.excesso)} L acima da capacidade`
    : `${numero(r.livre)} L livres`
  return (
    <div className={`tanque-area ${grande ? 'grande' : ''} ${r.excesso ? 'cheio' : ''}`}>
      <div className="tanque" role="img" aria-label={`Tanque com ${numero(r.litros)} de ${numero(capacidade)} litros`}>
        <div className="leite" style={{ width: `${r.percentual}%` }} />
        <i /><i /><i />
      </div>
      <p className="tanque-texto">
        <strong>{numero(r.litros)} L</strong>
        <span>{livre}</span>
      </p>
      {grande && (
        <p className="tanque-detalhe">
          Caminhão de {numero(capacidade)} L, com leite de {r.produtores} {r.produtores === 1 ? 'produtor' : 'produtores'}
        </p>
      )}
    </div>
  )
}

export const Pendente = () => <span className="selo pendente">Aguardando envio</span>
export const Carregando = () => <p className="vazio">Carregando…</p>
export const Erro = ({ children }: { children: ReactNode }) => children ? <p className="erro-geral" role="alert">{children}</p> : null
