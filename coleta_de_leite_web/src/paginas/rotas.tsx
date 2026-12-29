import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { BotaoSair, Campo, Carregando, Confirmar, Erro, Escolha, Pendente, Tanque, Topo } from '../componentes'
import {
  DIAS_OFFLINE, alterarRota, criarRota, excluirRota, refRota, useColetasDaRota, useDocumento, useRotas, type Item,
} from '../dados'
import { TIPOS_ROTA, dataBr, lerInteiro, numero, type Coleta, type Rota } from '../dominio'
import { useDadosMotorista } from '../sessao'

export function ListaDeRotas({ uid }: { uid: string }) {
  const { rotas, coletas, carregando, erro } = useDadosMotorista()
  const [data, setData] = useState('')
  return (
    <>
      <Topo titulo="Minhas rotas" acoes={<BotaoSair />} />
      <main>
        <BuscaPorData data={data} mudar={setData} />
        {data ? <RotasDoDia uid={uid} data={data} /> : (
          <>
            <Erro>{erro}</Erro>
            {carregando ? <Carregando /> : !erro && !rotas.length ? (
              <p className="vazio">Nenhuma rota nos últimos {DIAS_OFFLINE} dias. Inicie uma rota para registrar as coletas.</p>
            ) : (
              <ul className="lista">
                {rotas.map((r) => (
                  <CartaoRota key={r.id} rota={r} coletas={coletas.filter((c) => c.rotaId === r.id)} />
                ))}
              </ul>
            )}
          </>
        )}
      </main>
      <div className="rodape"><Link className="botao" to="/rotas/nova">Iniciar rota</Link></div>
    </>
  )
}

export function BuscaPorData({ data, mudar }: { data: string; mudar: (d: string) => void }) {
  return (
    <div className="busca">
      <Campo rotulo="Buscar por data" type="date" value={data} onChange={(e) => mudar(e.target.value)} />
      {data && <button className="botao secundario" onClick={() => mudar('')}>Limpar</button>}
    </div>
  )
}

export function RotasDoDia({ uid, data }: { uid: string; data: string }) {
  const { itens, carregando, erro } = useRotas(uid, data)
  if (carregando) return <Carregando />
  if (erro) return <Erro>{erro}</Erro>
  if (!itens.length) {
    return (
      <p className="vazio">
        Nenhuma rota em {dataBr(data)}.
        {!navigator.onLine && ` Sem internet, a busca só encontra o que está neste aparelho (últimos ${DIAS_OFFLINE} dias).`}
      </p>
    )
  }
  return <ul className="lista">{itens.map((r) => <CartaoRotaComBusca key={r.id} rota={r} />)}</ul>
}

export function CartaoRotaComBusca({ rota }: { rota: Item<Rota> }) {
  const { itens, carregando } = useColetasDaRota(rota)
  return <CartaoRota rota={rota} coletas={carregando ? undefined : itens} />
}

export function CartaoRota({ rota, coletas }: { rota: Item<Rota>; coletas?: Coleta[] }) {
  return (
    <li>
      <Link to={`/rotas/${rota.id}`} className="cartao">
        <div className="linha">
          <h2>{rota.nome}</h2>
          <time dateTime={rota.data}>{dataBr(rota.data)}</time>
        </div>
        <p className="apoio">{rota.tipo} {rota.pendente && <Pendente />}</p>
        {coletas && <Tanque capacidade={rota.capacidade} coletas={coletas} />}
      </Link>
    </li>
  )
}

const hora = (c: Coleta) => c.coletadoEm.toDate().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

export function RotaDetalhe({ admin }: { admin?: boolean }) {
  const { id } = useParams()
  const navegar = useNavigate()
  const { item: rota, carregando, erro } = useDocumento<Rota>(refRota(id!))
  const { itens, carregando: carregandoColetas, erro: erroColetas } = useColetasDaRota(rota)
  const [excluindo, setExcluindo] = useState(false)
  const voltar = admin && rota ? `/motoristas/${rota.motoristaId}` : '/'
  if (carregando) return <Carregando />
  if (!rota) return <NaoEncontrado oQue="Rota" erro={erro} />
  const coletas = [...itens].sort((a, b) => a.coletadoEm.toMillis() - b.coletadoEm.toMillis())
  return (
    <>
      <Topo titulo={rota.nome} voltar={voltar} />
      <main>
        <p className="apoio">{rota.tipo} em {dataBr(rota.data)} {rota.pendente && <Pendente />}</p>
        {!carregandoColetas && <Tanque capacidade={rota.capacidade} coletas={itens} grande />}
        <Erro>{erroColetas}</Erro>
        <h2 className="secao">Coletas</h2>
        {carregandoColetas ? <Carregando /> : !coletas.length ? (
          <p className="vazio">{admin ? 'Nenhuma coleta registrada nesta rota.' : 'Nenhuma coleta ainda. Registre a primeira ao chegar no produtor.'}</p>
        ) : (
          <ul className="lista junta">
            {coletas.map((c) => (
              <li key={c.id}>
                <Link to={`/coletas/${c.id}`} className={`coleta ${c.alizarol === 'Aprovado' ? '' : 'recusada'}`}>
                  <span className="nome">{c.produtor}</span>
                  <strong>{numero(c.litros)} L</strong>
                  <span className="apoio">
                    {hora(c)}
                    {c.alizarol !== 'Aprovado' && <span className="selo recusado">Não coletado</span>}
                    {c.retificado && <span className="selo">Retificado</span>}
                    {c.pendente && <Pendente />}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {!admin && (
          <div className="acoes">
            <Link className="botao secundario" to={`/rotas/${rota.id}/editar`}>Editar rota</Link>
            <button className="botao secundario texto-perigo" onClick={() => setExcluindo(true)}>Excluir rota</button>
          </div>
        )}
      </main>
      {!admin && <div className="rodape"><Link className="botao" to={`/rotas/${rota.id}/coletar`}>Registrar coleta</Link></div>}
      {excluindo && (
        <Confirmar titulo={`Excluir a rota ${rota.nome}?`} perigo acao="Excluir rota"
          texto={itens.length ? `As coletas desta rota (${itens.length}) também serão excluídas. Não dá para desfazer.` : 'Não dá para desfazer.'}
          aoConfirmar={() => { navegar('/', { replace: true }); void excluirRota(rota) }}
          aoFechar={() => setExcluindo(false)} />
      )}
    </>
  )
}

export function NaoEncontrado({ oQue, erro }: { oQue: string; erro?: string }) {
  return (
    <>
      <Topo titulo={`${oQue} não encontrada`} voltar="/" />
      <main><p className="vazio">{erro || 'Ela pode ter sido excluída ou não estar disponível sem internet.'}</p></main>
    </>
  )
}

export function RotaForm() {
  const { id } = useParams()
  const navegar = useNavigate()
  const { item, carregando } = useDocumento<Rota>(id ? refRota(id) : null)
  const [d, setD] = useState<{ nome: string; tipo: string; capacidade: string } | null>(id ? null : { nome: '', tipo: TIPOS_ROTA[0], capacidade: '' })
  const [tentou, setTentou] = useState(false)
  useEffect(() => {
    if (item && !d) setD({ nome: item.nome, tipo: item.tipo, capacidade: String(item.capacidade) })
  }, [item, d])
  if (carregando) return <Carregando />
  if (id && !item) return <NaoEncontrado oQue="Rota" />
  if (!d) return null
  const capacidade = lerInteiro(d.capacidade)
  const erros = {
    nome: d.nome.trim() ? '' : 'Dê um nome à rota.',
    capacidade: capacidade ? '' : 'Informe a capacidade em litros, só com números.',
  }
  const salvar = (e: FormEvent) => {
    e.preventDefault()
    setTentou(true)
    if (erros.nome || erros.capacidade) return
    const dados = { nome: d.nome.trim(), tipo: d.tipo as Rota['tipo'], capacidade: capacidade! }
    if (id) {
      alterarRota(id, dados)
      navegar(`/rotas/${id}`, { replace: true })
    } else {
      navegar(`/rotas/${criarRota(dados)}`, { replace: true })
    }
  }
  return (
    <>
      <Topo titulo={id ? 'Editar rota' : 'Iniciar rota'} voltar={id ? `/rotas/${id}` : '/'} />
      <main>
        <form onSubmit={salvar} noValidate>
          <Campo rotulo="Nome da rota" maxLength={40} autoCapitalize="words" value={d.nome} erro={tentou ? erros.nome : ''} onChange={(e) => setD({ ...d, nome: e.target.value })} />
          <Campo rotulo="Capacidade do caminhão (litros)" inputMode="numeric" maxLength={5} value={d.capacidade} erro={tentou ? erros.capacidade : ''} onChange={(e) => setD({ ...d, capacidade: e.target.value })} />
          <Escolha rotulo="Tipo de rota" opcoes={TIPOS_ROTA} value={d.tipo} onChange={(e) => setD({ ...d, tipo: e.target.value })} />
          <button className="botao">{id ? 'Salvar rota' : 'Iniciar rota'}</button>
        </form>
      </main>
    </>
  )
}
