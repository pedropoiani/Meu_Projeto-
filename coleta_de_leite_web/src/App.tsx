import { Navigate, Route, Routes } from 'react-router-dom'
import { AvisoDeAtualizacao, BarraDeEnvio, Carregando } from './componentes'
import { AguardandoLiberacao, CompletarCadastro, Entrar, Registrar, SemPerfilOffline } from './paginas/acesso'
import { Motorista, Motoristas, NovoMotorista } from './paginas/admin'
import { ColetaDetalhe, ColetaForm } from './paginas/coletas'
import { ListaDeRotas, RotaDetalhe, RotaForm } from './paginas/rotas'
import { ProvedorMotorista, useSessao } from './sessao'

export function App() {
  return (
    <>
      <Conteudo />
      <AvisoDeAtualizacao />
    </>
  )
}

function Conteudo() {
  const { user, perfil } = useSessao()
  if (user === undefined || (user && perfil.carregando)) return <Carregando />
  if (!user) {
    return (
      <Routes>
        <Route path="/cadastro" element={<Registrar />} />
        <Route path="*" element={<Entrar />} />
      </Routes>
    )
  }
  if (!perfil.item) {
    return perfil.doCache || perfil.erro ? <SemPerfilOffline erro={perfil.erro} /> : <CompletarCadastro user={user} />
  }
  if (!perfil.item.ativo) return <AguardandoLiberacao nome={perfil.item.nome} />

  if (perfil.item.papel === 'admin') {
    return (
      <div className="painel">
        <BarraDeEnvio />
        <Routes>
          <Route path="/" element={<Motoristas />} />
          <Route path="/motoristas/novo" element={<NovoMotorista />} />
          <Route path="/motoristas/:uid" element={<Motorista />} />
          <Route path="/rotas/:id" element={<RotaDetalhe admin />} />
          <Route path="/coletas/:id" element={<ColetaDetalhe admin />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    )
  }
  return (
    <ProvedorMotorista uid={user.uid}>
      <BarraDeEnvio />
      <Routes>
        <Route path="/" element={<ListaDeRotas uid={user.uid} />} />
        <Route path="/rotas/nova" element={<RotaForm />} />
        <Route path="/rotas/:id" element={<RotaDetalhe />} />
        <Route path="/rotas/:id/editar" element={<RotaForm />} />
        <Route path="/rotas/:id/coletar" element={<ColetaForm />} />
        <Route path="/coletas/:id" element={<ColetaDetalhe />} />
        <Route path="/coletas/:id/retificar" element={<ColetaForm />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </ProvedorMotorista>
  )
}
