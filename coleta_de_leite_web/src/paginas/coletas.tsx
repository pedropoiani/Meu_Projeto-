import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Campo, Carregando, Confirmar, Opcoes, Pendente, Topo } from '../componentes'
import { criarColeta, excluirColeta, refColeta, retificarColeta, useDocumento } from '../dados'
import { ALIZAROL, TEMPERATURAS, decimosDe, lerDecimal, lerInteiro, numero, resumir, temperaturaInteira, type Coleta, type Rota } from '../dominio'
import { useDadosMotorista } from '../sessao'
import { NaoEncontrado } from './rotas'

export function ColetaDetalhe({ admin }: { admin?: boolean }) {
  const { id } = useParams()
  const navegar = useNavigate()
  const { item: c, carregando, erro } = useDocumento<Coleta>(refColeta(id!))
  const [excluindo, setExcluindo] = useState(false)
  if (carregando) return <Carregando />
  if (!c) return <NaoEncontrado oQue="Coleta" erro={erro} />
  const aprovado = c.alizarol === 'Aprovado'
  const campos: [string, string][] = [
    ['Temperatura', c.temperatura],
    ['Medida da régua', numero(c.medida)],
    ['Compartimento', c.compartimento],
    ['Número da amostra', c.amostra],
    ['Data da coleta', c.coletadoEm.toDate().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })],
  ]
  return (
    <>
      <Topo titulo={c.produtor} voltar={`/rotas/${c.rotaId}`} />
      <main>
        {c.pendente && <Pendente />}
        <div className={`resultado ${aprovado ? '' : 'recusado'}`}>
          <p className="litros">{numero(c.litros)} L</p>
          <p>{aprovado ? 'Aprovado no alizarol' : 'Não aprovado no alizarol. Leite não coletado.'}</p>
        </div>
        <dl className="ficha">
          {campos.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          {c.retificado && <div><dt>Motivo da retificação</dt><dd>{c.observacao}</dd></div>}
        </dl>
        {!admin && (
          <div className="acoes">
            <Link className="botao discreto" to={`/coletas/${c.id}/retificar`}>Retificar coleta</Link>
            <button className="botao discreto texto-perigo" onClick={() => setExcluindo(true)}>Excluir coleta</button>
          </div>
        )}
      </main>
      {excluindo && (
        <Confirmar titulo={`Excluir a coleta de ${c.produtor}?`} texto="Não dá para desfazer." acao="Excluir coleta" perigo
          aoConfirmar={() => { navegar(`/rotas/${c.rotaId}`, { replace: true }); excluirColeta(c.id) }}
          aoFechar={() => setExcluindo(false)} />
      )}
    </>
  )
}

const VAZIO = { produtor: '', amostra: '', medida: '', litros: '', compartimento: '', temperatura: '', alizarol: '', observacao: '' }

/** Diz, antes de salvar, se o leite cabe no caminhão. */
function prever(rota: Rota | undefined, outras: Coleta[], litros: number | null, alizarol: string) {
  if (alizarol === 'Não Aprovado') return { texto: 'Fica registrado, mas não entra na carga do caminhão.' }
  if (!rota || !litros) return null
  const r = resumir(rota.capacidade, [...outras, { litros, alizarol: 'Aprovado' }])
  return r.excesso
    ? { texto: `Passa ${numero(r.excesso)} L da capacidade do caminhão.`, alerta: true }
    : { texto: `Cabe. Ainda sobram ${numero(r.livre)} L livres.` }
}

/** Nova coleta em /rotas/:id/coletar; retificação em /coletas/:id/retificar. */
export function ColetaForm() {
  const { id } = useParams()
  const retificando = useLocation().pathname.startsWith('/coletas/')
  const navegar = useNavigate()
  const { item, carregando } = useDocumento<Coleta>(retificando ? refColeta(id!) : null)
  const [d, setD] = useState<typeof VAZIO | null>(retificando ? null : VAZIO)
  const [tentou, setTentou] = useState(false)
  const { rotas, coletas } = useDadosMotorista()
  useEffect(() => {
    if (item && !d) {
      setD({
        produtor: item.produtor, amostra: item.amostra, medida: String(item.medida).replace('.', ','),
        litros: String(item.litros), compartimento: item.compartimento, temperatura: item.temperatura,
        alizarol: item.alizarol, observacao: item.observacao,
      })
    }
  }, [item, d])
  if (carregando) return <Carregando />
  if (retificando && !item) return <NaoEncontrado oQue="Coleta" />
  if (!d) return null

  const litros = lerInteiro(d.litros)
  const medida = lerDecimal(d.medida)
  const obrigatorio = (k: keyof typeof VAZIO, m: string) => (d[k].trim() ? '' : m)
  const erros: Partial<Record<keyof typeof VAZIO, string>> = {
    produtor: obrigatorio('produtor', 'Informe o produtor.'),
    litros: litros ? '' : 'Informe os litros, só com números inteiros.',
    medida: medida !== null ? '' : 'Informe a medida da régua. Exemplo: 42,5',
    amostra: obrigatorio('amostra', 'Informe o número da amostra.'),
    compartimento: obrigatorio('compartimento', 'Informe o compartimento do tanque.'),
    temperatura: obrigatorio('temperatura', 'Escolha a temperatura do leite.'),
    alizarol: obrigatorio('alizarol', 'Escolha o resultado do teste de alizarol.'),
    observacao: retificando ? obrigatorio('observacao', 'Explique o motivo da retificação.') : '',
  }
  const campo = (k: keyof typeof VAZIO) => ({
    value: d[k],
    erro: tentou ? erros[k] : '',
    onChange: (e: { target: { value: string } }) => setD({ ...d, [k]: e.target.value }),
  })
  const escolha = (k: 'alizarol' | 'temperatura') => ({
    valor: d[k],
    erro: tentou ? erros[k] : '',
    mudar: (v: string) => setD({ ...d, [k]: v }),
  })
  const decimos = decimosDe(d.temperatura)
  const rota = rotas.find((r) => r.id === (retificando ? item!.rotaId : id))
  const previsao = prever(rota, coletas.filter((c) => c.rotaId === rota?.id && c.id !== item?.id), litros, d.alizarol)
  const salvar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setTentou(true)
    if (Object.values(erros).some(Boolean)) {
      const form = e.currentTarget
      requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    const dados = {
      produtor: d.produtor.trim(), litros: litros!, medida: medida!, temperatura: d.temperatura,
      alizarol: d.alizarol as Coleta['alizarol'], amostra: d.amostra.trim(),
      compartimento: d.compartimento.trim(), observacao: d.observacao.trim(),
    }
    if (retificando) {
      retificarColeta(id!, dados)
      navegar(`/coletas/${id}`, { replace: true })
    } else {
      criarColeta(id!, dados)
      navegar(`/rotas/${id}`, { replace: true })
    }
  }
  return (
    <>
      <Topo titulo={retificando ? 'Retificar coleta' : 'Registrar coleta'} voltar={retificando ? `/coletas/${id}` : `/rotas/${id}`} />
      <main>
        <form onSubmit={salvar} noValidate>
          <Campo rotulo="Produtor" maxLength={40} autoCapitalize="words" {...campo('produtor')} />
          <Opcoes className="alizarol" rotulo="Teste de alizarol" {...escolha('alizarol')} opcoes={[
            { valor: ALIZAROL[0], texto: 'Aprovado', classe: 'sim' },
            { valor: ALIZAROL[1], texto: 'Não aprovado', classe: 'nao' },
          ]} />
          <Opcoes className="temperaturas" rotulo="Temperatura do leite" {...escolha('temperatura')} valor={temperaturaInteira(d.temperatura)}
            opcoes={TEMPERATURAS.map((t) => ({ valor: t, texto: t.replace('°C', '°').replace('Maior que', 'Mais de'), classe: t.length > 5 ? 'larga' : '' }))} />
          {decimos.length > 0 && (
            <Opcoes className="temperaturas decimos" rotulo="Temperatura quebrada, se precisar" {...escolha('temperatura')}
              opcoes={decimos.map((t, i) => ({ valor: t, texto: i ? t.replace('C', '') : t.replace('°C', ',0°') }))} />
          )}
          <div>
            <Campo rotulo="Litros" unidade="L" className="grande" inputMode="numeric" maxLength={5} {...campo('litros')} />
            {previsao && <p className={`previsao ${previsao.alerta ? 'alerta' : ''}`} role="status">{previsao.texto}</p>}
          </div>
          <Campo rotulo="Medida da régua" inputMode="decimal" maxLength={6} {...campo('medida')} />
          <div className="dupla">
            <Campo rotulo="Compartimento" maxLength={10} {...campo('compartimento')} />
            <Campo rotulo="Nº da amostra" inputMode="numeric" maxLength={10} {...campo('amostra')} />
          </div>
          {retificando && <Campo rotulo="Motivo da retificação" maxLength={200} {...campo('observacao')} />}
          <button className="botao">{retificando ? 'Salvar retificação' : 'Salvar coleta'}</button>
        </form>
      </main>
    </>
  )
}
