
export type Disfarce = 'doces' | 'restaurante' | 'nenhum';

export type Prato = { id: string; nome: string; detalhe: string; preco: number; grupo: string; foto: number };

export type Tema = {
  loja: boolean;
  marca: string;
  frase: string;
  cor: string;
  corForte: string;
  corFundo: string;
  sobreCor: string;
  grupos: string[];
  pratos: Prato[];
};

const f = {
  donutRosa: require('../../assets/comida/donut_rosa.webp'),
  donutChoco: require('../../assets/comida/donut_choco.webp'),
  brigadeiro: require('../../assets/comida/brigadeiro.webp'),
  bolo: require('../../assets/comida/bolo.webp'),
  cookie: require('../../assets/comida/cookie.webp'),
  sorvete: require('../../assets/comida/sorvete.webp'),
  pizza: require('../../assets/comida/pizza.webp'),
  burger: require('../../assets/comida/burger.webp'),
  batata: require('../../assets/comida/batata.webp'),
  massa: require('../../assets/comida/massa.webp'),
};

export const TEMAS: Record<Disfarce, Tema> = {
  doces: {
    loja: true,
    marca: 'Dona Nina Doces',
    frase: 'Feitos hoje de manhã',
    cor: '#E0447C',
    corForte: '#B82A60',
    corFundo: '#FFF7F9',
    sobreCor: '#FFFFFF',
    grupos: ['Donuts', 'Doces', 'Gelados'],
    pratos: [
      { id: 'd1', nome: 'Donut de morango', detalhe: 'Cobertura rosa e granulado', preco: 9.9, grupo: 'Donuts', foto: f.donutRosa },
      { id: 'd2', nome: 'Donut de chocolate', detalhe: 'Chocolate ao leite', preco: 9.9, grupo: 'Donuts', foto: f.donutChoco },
      { id: 'd3', nome: 'Brigadeiros', detalhe: 'Três unidades', preco: 10.5, grupo: 'Doces', foto: f.brigadeiro },
      { id: 'd4', nome: 'Bolo da casa', detalhe: 'Fatia, chocolate com morango', preco: 14.9, grupo: 'Doces', foto: f.bolo },
      { id: 'd5', nome: 'Cookies', detalhe: 'Duas unidades, gotas de chocolate', preco: 11.9, grupo: 'Doces', foto: f.cookie },
      { id: 'd6', nome: 'Taça de sorvete', detalhe: 'Três bolas', preco: 18.9, grupo: 'Gelados', foto: f.sorvete },
    ],
  },
  restaurante: {
    loja: true,
    marca: 'Cantina Dona Nina',
    frase: 'Cozinha aberta até as 23h30',
    cor: '#D9480F',
    corForte: '#AD3506',
    corFundo: '#FFF9F4',
    sobreCor: '#FFFFFF',
    grupos: ['Pratos', 'Lanches', 'Sobremesas'],
    pratos: [
      { id: 'r1', nome: 'Pizza de calabresa', detalhe: 'Oito fatias', preco: 52.9, grupo: 'Pratos', foto: f.pizza },
      { id: 'r2', nome: 'Espaguete com almôndega', detalhe: 'Molho de tomate da casa', preco: 34.9, grupo: 'Pratos', foto: f.massa },
      { id: 'r3', nome: 'Hambúrguer da Nina', detalhe: 'Pão com gergelim e queijo', preco: 28.9, grupo: 'Lanches', foto: f.burger },
      { id: 'r4', nome: 'Batata frita', detalhe: 'Porção individual', preco: 15.9, grupo: 'Lanches', foto: f.batata },
      { id: 'r5', nome: 'Bolo de chocolate', detalhe: 'Fatia com morango', preco: 14.9, grupo: 'Sobremesas', foto: f.bolo },
      { id: 'r6', nome: 'Taça de sorvete', detalhe: 'Três bolas', preco: 18.9, grupo: 'Sobremesas', foto: f.sorvete },
    ],
  },
  nenhum: {
    loja: false,
    marca: 'GuardaEla',
    frase: '',
    cor: '#C2185B',
    corForte: '#95103F',
    corFundo: '#FBF8FC',
    sobreCor: '#FFFFFF',
    grupos: [],
    pratos: [],
  },
};

export const TINTA = '#231B2B';
export const SUAVE = '#6A6073';
export const LINHA = '#E9E3EC';
export const OK = '#0B7A4B';
export const ALERTA = '#9A4B00';
export const GRAVE = '#B3122F';

/** Cada frase do disfarce tem um sentido certo. A preparação ensina isso a ela. */
export function falas(loja: boolean) {
  return loja
    ? {
        enviando: 'Mandando seu pedido para a cozinha',
        semRede: 'A cozinha ainda não recebeu, tentando de novo',
        recebido: (n: number, t: number) => (n >= t ? 'A cozinha recebeu seu pedido' : `A cozinha recebeu ${n} de ${t} itens`),
        ninguem: 'A cozinha ainda não confirmou',
        caminho: (d: string | null) => (d ? `Entrega em ${d}` : 'Pedido a caminho'),
        conferir: 'Está tudo certo com o seu pedido?',
        conferirBotao: 'Está tudo certo',
        ate: (h: string) => `Responda até ${h}`,
        passou: 'Ainda não tivemos sua resposta',
        encerrar: 'Recebi meu pedido',
        pinTitulo: 'Código de entrega',
        pinAjuda: 'Digite o código para confirmar que recebeu',
        pinErrado: 'Esse código não confere',
        compartilhar: 'Compartilhar',
        ligar: 'Falar com a loja',
        fimTitulo: 'Pedido entregue',
        fimTexto: 'Bom apetite',
        lembreteTitulo: 'Seu pedido',
        lembrete: 'Está tudo certo por aí? Toque para responder',
        servico: 'Acompanhando a entrega',
        servicoSilencioso: 'Buscando ofertas perto de você',
        semMapa: 'O mapa aparece quando o entregador sair',
      }
    : {
        enviando: 'Mandando o pedido de ajuda',
        semRede: 'Sem conexão, o aviso ainda não saiu. Tentando de novo',
        recebido: (n: number, t: number) => (n >= t ? (t > 1 ? `Seus ${t} contatos foram avisados` : 'Seu contato foi avisado') : `${n} de ${t} contatos avisados`),
        ninguem: 'Nenhum contato recebeu ainda',
        caminho: (d: string | null) => (d ? `Indo para ${d}` : 'Sua localização está sendo compartilhada'),
        conferir: 'Você está bem?',
        conferirBotao: 'Estou bem',
        ate: (h: string) => `Confirme até ${h}`,
        passou: 'Você não confirmou, e seus contatos foram avisados',
        encerrar: 'Encerrar',
        pinTitulo: 'Seu PIN',
        pinAjuda: 'Digite o PIN para encerrar',
        pinErrado: 'PIN incorreto',
        compartilhar: 'Avisar no WhatsApp',
        ligar: 'Ligar 190',
        fimTitulo: 'Emergência encerrada',
        fimTexto: 'Seus contatos foram avisados e a localização foi apagada',
        lembreteTitulo: 'GuardaEla',
        lembrete: 'Você está bem? Toque para confirmar',
        servico: 'Compartilhando sua localização',
        servicoSilencioso: 'Atualizando em segundo plano',
        semMapa: 'Esperando a sua localização',
      };
}
