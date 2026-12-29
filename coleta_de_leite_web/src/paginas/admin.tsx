import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { BotaoSair, Campo, Carregando, Confirmar, Erro, Topo } from '../componentes'
import {
  DIAS_OFFLINE, alterarMotorista, criarPerfil, refUsuario, useDocumento, useMotoristas, useRotas, type Item,
} from '../dados'
import type { Usuario } from '../dominio'
import { criarContaDeMotorista, mensagemDeErro } from '../firebase'
import { BuscaPorData, CartaoRotaComBusca, NaoEncontrado, RotasDoDia } from './rotas'

export function Motoristas() {
  const { itens, carregando, erro } = useMotoristas()
  const ordenados = [...itens].sort((a, b) => Number(a.ativo) - Number(b.ativo) || a.nome.localeCompare(b.nome))
  return (
    <>
      <Topo titulo="Motoristas" acoes={<BotaoSair />} />
      <main>
        <Erro>{erro}</Erro>
        <Link className="botao encaixado" to="/motoristas/novo">Cadastrar motorista</Link>
        {carregando ? <Carregando /> : !itens.length && !erro ? <p className="vazio">Nenhum motorista cadastrado.</p> : (
          <ul className="lista junta">
            {ordenados.map((m) => (
              <li key={m.id}>
                <Link to={`/motoristas/${m.id}`} className="coleta">
                  <span className="nome">{m.nome}</span>
                  <span>{m.matricula ? `Matrícula ${m.matricula}` : 'Sem matrícula'}</span>
                  <span className="apoio">{m.email} {!m.ativo && <span className="selo recusado">Sem acesso</span>}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  )
}

export function NovoMotorista() {
  const navegar = useNavigate()
  const [d, setD] = useState({ nome: '', matricula: '', email: '', senha: '' })
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const campo = (k: keyof typeof d) => ({ value: d[k], onChange: (e: { target: { value: string } }) => setD({ ...d, [k]: e.target.value }) })
  const salvar = async (e: FormEvent) => {
    e.preventDefault()
    if (!d.nome.trim() || !d.matricula.trim() || !d.email.trim()) return setErro('Preencha nome, matrícula e e-mail.')
    if (d.senha.length < 6) return setErro('A senha precisa ter pelo menos 6 caracteres.')
    setErro('')
    setOcupado(true)
    try {
      const email = d.email.trim().toLowerCase()
      const uid = await criarContaDeMotorista(email, d.senha)
      await criarPerfil(uid, { nome: d.nome.trim(), matricula: d.matricula.trim(), email, ativo: true })
      navegar(`/motoristas/${uid}`, { replace: true })
    } catch (e) {
      setErro(mensagemDeErro(e))
      setOcupado(false)
    }
  }
  return (
    <>
      <Topo titulo="Cadastrar motorista" voltar="/" />
      <main>
        <form onSubmit={salvar} noValidate>
          <Campo rotulo="Nome" maxLength={80} {...campo('nome')} />
          <Campo rotulo="Matrícula" maxLength={20} {...campo('matricula')} />
          <Campo rotulo="E-mail" type="email" autoComplete="off" {...campo('email')} />
          <Campo rotulo="Senha provisória" type="password" autoComplete="new-password" dica="O motorista pode trocar em “Esqueci a senha”." {...campo('senha')} />
          <Erro>{erro}</Erro>
          <button className="botao" disabled={ocupado}>Cadastrar motorista</button>
        </form>
      </main>
    </>
  )
}

export function Motorista() {
  const { uid } = useParams()
  const { item: m, carregando, erro } = useDocumento<Usuario>(refUsuario(uid!))
  const rotas = useRotas(uid!)
  const [data, setData] = useState('')
  if (carregando) return <Carregando />
  if (!m) return <NaoEncontrado oQue="Pessoa" erro={erro} />
  return (
    <>
      <Topo titulo={m.nome} voltar="/" />
      <main className="duas-colunas">
        <FichaMotorista key={m.id} m={m} />
        <section>
          <h2 className="secao">Rotas</h2>
          <BuscaPorData data={data} mudar={setData} />
          {data ? <RotasDoDia uid={m.id} data={data} /> : (
            <>
              <Erro>{rotas.erro}</Erro>
              {rotas.carregando ? <Carregando /> : !rotas.itens.length && !rotas.erro
                ? <p className="vazio">Nenhuma rota nos últimos {DIAS_OFFLINE} dias.</p>
                : <ul className="lista">{rotas.itens.map((r) => <CartaoRotaComBusca key={r.id} rota={r} />)}</ul>}
            </>
          )}
        </section>
      </main>
    </>
  )
}

function FichaMotorista({ m }: { m: Item<Usuario> }) {
  const [nome, setNome] = useState(m.nome)
  const [matricula, setMatricula] = useState(m.matricula)
  const [mensagem, setMensagem] = useState('')
  const [erro, setErro] = useState('')
  const [bloqueando, setBloqueando] = useState(false)
  const alterar = async (dados: Parameters<typeof alterarMotorista>[1], ok: string) => {
    setErro('')
    setMensagem('')
    if (!navigator.onLine) return setErro('Conecte-se à internet para alterar o cadastro.')
    try {
      await alterarMotorista(m.id, dados)
      setMensagem(ok)
    } catch (e) { setErro(mensagemDeErro(e)) }
  }
  const salvar = (e: FormEvent) => {
    e.preventDefault()
    if (!nome.trim()) return setErro('Preencha o nome.')
    void alterar({ nome: nome.trim(), matricula: matricula.trim() }, 'Cadastro salvo.')
  }
  return (
    <section>
      <h2 className="secao">Cadastro</h2>
      <form onSubmit={salvar} noValidate>
        <Campo rotulo="Nome" maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} />
        <Campo rotulo="Matrícula" maxLength={20} value={matricula} onChange={(e) => setMatricula(e.target.value)} />
        <Campo rotulo="E-mail" value={m.email} readOnly />
        <Erro>{erro}</Erro>
        {mensagem && <p role="status" className="aviso">{mensagem}</p>}
        <button className="botao">Salvar cadastro</button>
        {m.ativo
          ? <button type="button" className="botao secundario texto-perigo" onClick={() => setBloqueando(true)}>Bloquear acesso</button>
          : <button type="button" className="botao secundario" onClick={() => alterar({ ativo: true }, 'Acesso liberado.')}>Liberar acesso</button>}
      </form>
      {bloqueando && (
        <Confirmar titulo={`Bloquear o acesso de ${m.nome}?`} acao="Bloquear acesso" perigo
          texto="Registros feitos sem internet e ainda não enviados serão recusados e perdidos. Confirme antes se está tudo enviado."
          aoConfirmar={() => alterar({ ativo: false }, 'Acesso bloqueado.')} aoFechar={() => setBloqueando(false)} />
      )}
    </section>
  )
}
