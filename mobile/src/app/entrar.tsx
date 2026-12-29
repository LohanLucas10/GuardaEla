import Constants from 'expo-constants';
import { useState } from 'react';
import { View } from 'react-native';

import { abrirDemo, abrirSessao } from '../lib/estado';
import { GRAVE } from '../lib/tema';
import { Botao, Campo, T, Tela } from '../ui/base';

const PADRAO = (Constants.expoConfig?.extra?.servidor as string | undefined) ?? '';

export default function Entrar() {
  const [novo, setNovo] = useState(true);
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [base, setBase] = useState(PADRAO);
  const [outro, setOutro] = useState(!PADRAO);
  const [erro, setErro] = useState<string | null>(null);
  const [vai, setVai] = useState(false);
  const enviar = async () => {
    if (!base.trim()) return setErro('Preencha o endereço do servidor, ou use a demonstração.');
    if (novo && senha.length < 8) return setErro('A senha precisa de pelo menos 8 caracteres.');
    setErro(null);
    setVai(true);
    try {
      const url = /^https?:\/\//.test(base.trim()) ? base.trim() : 'https://' + base.trim();
      await abrirSessao(url, (s) => (novo ? s.cadastrar(nome, email, senha) : s.entrar(email, senha)));
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Algo deu errado.');
      setVai(false);
    }
  };
  return (
    <Tela>
      <View style={{ gap: 6, marginTop: 20 }}>
        <T forte tam={30} accessibilityRole="header">GuardaEla</T>
        <T suave>Avisa quem você confia e mostra onde você está, com a opção de se disfarçar de loja quando for preciso.</T>
      </View>
      {novo ? <Campo rotulo="Como te chamam" value={nome} onChangeText={setNome} autoComplete="name" ajuda="É o nome que os seus contatos vão ler no aviso" /> : null}
      <Campo rotulo="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <Campo rotulo="Senha" value={senha} onChangeText={setSenha} secureTextEntry autoCapitalize="none" autoComplete={novo ? 'new-password' : 'current-password'} />
      {outro ? <Campo rotulo="Servidor" value={base} onChangeText={setBase} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://" ajuda="Onde o GuardaEla está hospedado" /> : null}
      {erro ? <T accessibilityRole="alert" style={{ color: GRAVE }}>{erro}</T> : null}
      <Botao texto={novo ? 'Criar conta' : 'Entrar'} aoTocar={enviar} ocupado={vai} />
      <Botao tipo="texto" texto={novo ? 'Já tenho conta' : 'Criar uma conta'} aoTocar={() => { setNovo(!novo); setErro(null); }} />
      {outro ? null : <Botao tipo="texto" texto="Usar outro servidor" aoTocar={() => setOutro(true)} />}
      <Botao tipo="leve" texto="Ver a demonstração" aoTocar={() => void abrirDemo()} />
      <T suave tam={14}>Esta é uma versão de teste, não conte com ela numa emergência de verdade. Na demonstração nada é enviado para ninguém. Em risco imediato, ligue 190 ou 180.</T>
    </Tela>
  );
}
