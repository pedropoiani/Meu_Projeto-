import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Caminhao } from '../Caminhao'
import {
  BotaoSair, Campo, Carga, Carregando, Confirmar, Erro, Opcoes, Pendente, ResumoDaCarga, Topo, Voltar, useTitulo,
} from '../componentes'
import {
  DIAS_OFFLINE, alterarRota, criarRota, excluirRota, refRota, useColetasDaRota, useDocumento, useRotas, type Item,
} from '../dados'
import { TIPOS_ROTA, dataBr, dataLocal, diaEMes, lerInteiro, numero, resumir, type Coleta, type Rota } from '../dominio'
import { useDadosMotorista } from '../sessao'

export function ListaDeRotas({ uid }: { uid: string }) {
  useTitulo('Minhas rotas')
  const { rotas, coletas, carregando, erro } = useDadosMotorista()
  const [data, setData] = useState('')
  const hoje = dataLocal()
  const daRota = (r: Rota) => coletas.filter((c) => c.rotaId === r.id)
  // A rota iniciada por último hoje é a que está em andamento.
  const atual = rotas.filter((r) => r.data === hoje).sort((a, b) => b.criadoEm.toMillis() - a.criadoEm.toMillis())[0]
  const outras = rotas.filter((r) => r !== atual)
  return (
    <>
      <header className="cena">
        <div className="topo-linha">
          <img src="/icone-192.png" alt="Elite Leitera" width="44" height="44" />
          <BotaoSair />
        </div>
        {carregando ? <Carregando /> : atual ? (
          <>
            <Link to={`/rotas/${atual.id}`} className="cena-rota" draggable={false}>
              <h1>{atual.nome}</h1>
              <p>{atual.tipo}, hoje</p>
              <Cena rota={atual} coletas={daRota(atual)} />
            </Link>
            <div className="cena-acoes">
              <Link className="botao claro" to={`/rotas/${atual.id}/coletar`}>Registrar coleta</Link>
              <Link className="botao contorno" to="/rotas/nova">Iniciar outra rota</Link>
            </div>
          </>
        ) : (
          <>
            <h1>Nenhuma rota hoje</h1>
            <p>Informe o caminhão e comece a coletar.</p>
            <Caminhao chave="vazio" percentual={0} />
            <div className="cena-acoes"><Link className="botao claro" to="/rotas/nova">Iniciar rota</Link></div>
          </>
        )}
      </header>
      <main>
        <Erro>{erro}</Erro>
        <div className="titulo-busca">
          <h2>{data ? 'Rotas do dia' : 'Rotas anteriores'}</h2>
          <BuscaPorData data={data} mudar={setData} />
        </div>
        {data ? <RotasDoDia uid={uid} data={data} /> : !carregando && !erro && (
          outras.length
            ? <ul className="historico">{outras.map((r) => <LinhaRota key={r.id} rota={r} coletas={daRota(r)} />)}</ul>
            : <p className="vazio">Nenhuma outra rota nos últimos {DIAS_OFFLINE} dias.</p>
        )}
      </main>
    </>
  )
}

function Cena({ rota, coletas }: { rota: Rota; coletas: Coleta[] }) {
  const r = resumir(rota.capacidade, coletas)
  return (
    <>
      <Caminhao key={rota.id} chave={rota.id} percentual={r.percentual} excedido={r.excesso > 0} />
      <ResumoDaCarga capacidade={rota.capacidade} coletas={coletas} />
    </>
  )
}

export function BuscaPorData({ data, mudar }: { data: string; mudar: (d: string) => void }) {
  return (
    <div className="busca">
      <label>
        Buscar por data
        <input type="date" value={data} onChange={(e) => mudar(e.target.value)} />
      </label>
      {data && <button className="botao discreto" onClick={() => mudar('')}>Limpar</button>}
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
  return <ul className="historico">{itens.map((r) => <LinhaRotaComBusca key={r.id} rota={r} />)}</ul>
}

export function LinhaRotaComBusca({ rota }: { rota: Item<Rota> }) {
  const { itens, carregando } = useColetasDaRota(rota)
  return <LinhaRota rota={rota} coletas={carregando ? undefined : itens} />
}

function LinhaRota({ rota, coletas }: { rota: Item<Rota>; coletas?: Coleta[] }) {
  const { dia, mes } = diaEMes(rota.data)
  return (
    <li>
      <Link to={`/rotas/${rota.id}`} className="viagem">
        <time dateTime={rota.data} aria-label={dataBr(rota.data)}><b>{dia}</b>{mes}</time>
        <div>
          <strong>{rota.nome}</strong>
          <span>{rota.tipo}</span>
          {rota.pendente && <Pendente />}
        </div>
        {coletas && (
          <div className="viagem-carga">
            <strong>{numero(resumir(rota.capacidade, coletas).litros)} L</strong>
            <Carga capacidade={rota.capacidade} coletas={coletas} />
          </div>
        )}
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
  useTitulo(rota?.nome ?? 'Rota')
  if (carregando) return <Carregando />
  if (!rota) return <NaoEncontrado oQue="Rota" erro={erro} />
  const coletas = [...itens].sort((a, b) => a.coletadoEm.toMillis() - b.coletadoEm.toMillis())
  return (
    <>
      <header className="cena">
        <div className="topo-linha"><Voltar para={admin ? `/motoristas/${rota.motoristaId}` : '/'} /></div>
        <h1>{rota.nome}</h1>
        <p>{rota.tipo}, {dataBr(rota.data)}, caminhão de {numero(rota.capacidade)} L</p>
        <Cena rota={rota} coletas={itens} />
      </header>
      <main>
        {rota.pendente && <Pendente />}
        <Erro>{erroColetas}</Erro>
        <h2>Paradas</h2>
        {carregandoColetas ? <Carregando /> : !coletas.length ? (
          <p className="vazio">{admin ? 'Nenhuma coleta registrada nesta rota.' : 'Registre a primeira coleta ao chegar no produtor.'}</p>
        ) : (
          <ol className="estrada">
            {coletas.map((c) => (
              <li key={c.id} className={c.alizarol === 'Aprovado' ? '' : 'recusada'}>
                <Link to={`/coletas/${c.id}`}>
                  <time>{hora(c)}</time>
                  <strong>{c.produtor}</strong>
                  <b>{numero(c.litros)} L</b>
                  <span className="selos">
                    {c.alizarol !== 'Aprovado' && <span className="selo recusado">Não coletado</span>}
                    {c.retificado && <span className="selo">Retificado</span>}
                    {c.pendente && <Pendente />}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        )}
        {!admin && (
          <div className="acoes">
            <Link className="botao discreto" to={`/rotas/${rota.id}/editar`}>Editar rota</Link>
            <button className="botao discreto texto-perigo" onClick={() => setExcluindo(true)}>Excluir rota</button>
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
          <Campo rotulo="Capacidade do caminhão" unidade="litros" inputMode="numeric" maxLength={5} value={d.capacidade} erro={tentou ? erros.capacidade : ''} onChange={(e) => setD({ ...d, capacidade: e.target.value })} />
          <Opcoes rotulo="Tipo de rota" valor={d.tipo} mudar={(tipo) => setD({ ...d, tipo })}
            opcoes={TIPOS_ROTA.map((t) => ({ valor: t, texto: t.replace('Rota ', '') }))} />
          <button className="botao">{id ? 'Salvar rota' : 'Iniciar rota'}</button>
        </form>
      </main>
    </>
  )
}
