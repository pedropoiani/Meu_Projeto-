import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Campo, Carregando, Confirmar, Escolha, Pendente, Topo } from '../componentes'
import { criarColeta, excluirColeta, refColeta, retificarColeta, useDocumento } from '../dados'
import { ALIZAROL, TEMPERATURAS, lerDecimal, lerInteiro, numero, type Coleta } from '../dominio'
import { NaoEncontrado } from './rotas'

export function ColetaDetalhe({ admin }: { admin?: boolean }) {
  const { id } = useParams()
  const navegar = useNavigate()
  const { item: c, carregando, erro } = useDocumento<Coleta>(refColeta(id!))
  const [excluindo, setExcluindo] = useState(false)
  if (carregando) return <Carregando />
  if (!c) return <NaoEncontrado oQue="Coleta" erro={erro} />
  const campos: [string, string][] = [
    ['Litros', `${numero(c.litros)} L`],
    ['Alizarol', c.alizarol === 'Aprovado' ? 'Aprovado' : 'Não aprovado (leite não coletado)'],
    ['Temperatura', c.temperatura],
    ['Medida da régua', numero(c.medida)],
    ['Número da amostra', c.amostra],
    ['Compartimento', c.compartimento],
    ['Data da coleta', c.coletadoEm.toDate().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })],
  ]
  return (
    <>
      <Topo titulo={c.produtor} voltar={`/rotas/${c.rotaId}`} />
      <main>
        {c.pendente && <p className="ficha-selo"><Pendente /></p>}
        <dl className="ficha">
          {campos.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          {c.retificado && <div className="larga"><dt>Motivo da retificação</dt><dd>{c.observacao}</dd></div>}
        </dl>
        {!admin && (
          <div className="acoes">
            <Link className="botao secundario" to={`/coletas/${c.id}/retificar`}>Retificar coleta</Link>
            <button className="botao secundario texto-perigo" onClick={() => setExcluindo(true)}>Excluir coleta</button>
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

/** Nova coleta em /rotas/:id/coletar; retificação em /coletas/:id/retificar. */
export function ColetaForm() {
  const { id } = useParams()
  const retificando = location.pathname.startsWith('/coletas/')
  const navegar = useNavigate()
  const { item, carregando } = useDocumento<Coleta>(retificando ? refColeta(id!) : null)
  const [d, setD] = useState<typeof VAZIO | null>(retificando ? null : VAZIO)
  const [tentou, setTentou] = useState(false)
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
          <Escolha rotulo="Teste de alizarol" opcoes={ALIZAROL} {...campo('alizarol')} />
          {d.alizarol === 'Não Aprovado' && <p className="aviso">O registro será salvo, mas estes litros não entram na carga do caminhão.</p>}
          <Escolha rotulo="Temperatura do leite" opcoes={TEMPERATURAS} {...campo('temperatura')} />
          <div className="dupla">
            <Campo rotulo="Medida da régua" inputMode="decimal" maxLength={6} {...campo('medida')} />
            <Campo rotulo="Litros" inputMode="numeric" maxLength={5} {...campo('litros')} />
          </div>
          <div className="dupla">
            <Campo rotulo="Nº da amostra" inputMode="numeric" maxLength={10} {...campo('amostra')} />
            <Campo rotulo="Compartimento" maxLength={10} {...campo('compartimento')} />
          </div>
          {retificando && <Campo rotulo="Motivo da retificação" maxLength={200} {...campo('observacao')} />}
          <button className="botao">{retificando ? 'Salvar retificação' : 'Salvar coleta'}</button>
        </form>
      </main>
    </>
  )
}
