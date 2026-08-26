export type ThemeKey = 'dark' | 'light' | 'pink' | 'blue';

export type ColorPalette = {
  bg: string;
  bgElevated: string;
  bgSheet: string;
  surface: string;
  surfaceAlt: string;
  surfacePressed: string;
  border: string;
  borderStrong: string;
  text: string;
  textMuted: string;
  textDim: string;
  danger: string;
  dangerDeep: string;
  dangerSurface: string;
  success: string;
  successSurface: string;
  warning: string;
  warningSurface: string;
  accent: string;
  scrim: string;
};

export const THEMES: Record<ThemeKey, ColorPalette> = {
  dark: {
    bg: '#0A0A0F',
    bgElevated: '#111118',
    bgSheet: '#16161F',
    surface: 'rgba(255,255,255,0.06)',
    surfaceAlt: 'rgba(255,255,255,0.10)',
    surfacePressed: 'rgba(255,255,255,0.14)',
    border: 'rgba(255,255,255,0.09)',
    borderStrong: 'rgba(255,255,255,0.18)',
    text: '#F5F5F7',
    textMuted: '#8E8E99',
    textDim: '#48484F',
    danger: '#E11D48',
    dangerDeep: '#9F0E2D',
    dangerSurface: 'rgba(225,29,72,0.12)',
    success: '#30D158',
    successSurface: 'rgba(48,209,88,0.12)',
    warning: '#FF9F0A',
    warningSurface: 'rgba(255,159,10,0.12)',
    accent: '#E11D48',
    scrim: 'rgba(0,0,0,0.72)',
  },
  light: {
    bg: '#F5F5F7',
    bgElevated: '#FFFFFF',
    bgSheet: '#FFFFFF',
    surface: 'rgba(0,0,0,0.04)',
    surfaceAlt: 'rgba(0,0,0,0.07)',
    surfacePressed: 'rgba(0,0,0,0.10)',
    border: 'rgba(0,0,0,0.10)',
    borderStrong: 'rgba(0,0,0,0.20)',
    text: '#1C1C1E',
    textMuted: '#6C6C70',
    textDim: '#AEAEB2',
    danger: '#E11D48',
    dangerDeep: '#9F0E2D',
    dangerSurface: 'rgba(225,29,72,0.08)',
    success: '#34C759',
    successSurface: 'rgba(52,199,89,0.10)',
    warning: '#FF9500',
    warningSurface: 'rgba(255,149,0,0.10)',
    accent: '#E11D48',
    scrim: 'rgba(0,0,0,0.50)',
  },
  pink: {
    bg: '#130A10',
    bgElevated: '#1E0F19',
    bgSheet: '#231522',
    surface: 'rgba(255,182,213,0.07)',
    surfaceAlt: 'rgba(255,182,213,0.12)',
    surfacePressed: 'rgba(255,182,213,0.18)',
    border: 'rgba(255,182,213,0.12)',
    borderStrong: 'rgba(255,182,213,0.25)',
    text: '#FAF0F5',
    textMuted: '#C49AB8',
    textDim: '#7A5070',
    danger: '#FF2D78',
    dangerDeep: '#C4005A',
    dangerSurface: 'rgba(255,45,120,0.14)',
    success: '#30D158',
    successSurface: 'rgba(48,209,88,0.12)',
    warning: '#FF9F0A',
    warningSurface: 'rgba(255,159,10,0.12)',
    accent: '#FF2D78',
    scrim: 'rgba(0,0,0,0.75)',
  },
  blue: {
    bg: '#060C1A',
    bgElevated: '#0D1526',
    bgSheet: '#121C30',
    surface: 'rgba(120,180,255,0.07)',
    surfaceAlt: 'rgba(120,180,255,0.12)',
    surfacePressed: 'rgba(120,180,255,0.18)',
    border: 'rgba(120,180,255,0.12)',
    borderStrong: 'rgba(120,180,255,0.25)',
    text: '#EEF4FF',
    textMuted: '#7A9EC8',
    textDim: '#3A5580',
    danger: '#E11D48',
    dangerDeep: '#9F0E2D',
    dangerSurface: 'rgba(225,29,72,0.14)',
    success: '#30D158',
    successSurface: 'rgba(48,209,88,0.12)',
    warning: '#FF9F0A',
    warningSurface: 'rgba(255,159,10,0.12)',
    accent: '#3B8BFF',
    scrim: 'rgba(0,0,0,0.75)',
  },
};

export const THEME_LABELS: Record<ThemeKey, string> = {
  dark: 'Escuro',
  light: 'Claro',
  pink: 'Rosa',
  blue: 'Azul',
};

export type DisguiseKey = 'sos' | 'pizza' | 'donuts' | 'chocolate' | 'cafe';

export type DisguiseConfig = {
  label: string;
  caption: string;
  holdCaption: string;
  buttonColor: string;
  appName: string;
  tabTitle: string;
  isActive: boolean;
  // Fake UI text (shown when disguise active)
  heroTitle: string;
  heroSub: string;
  heroPill1: string;
  heroPill2: string;
  tile1: string;
  tile2: string;
  tile3: string;
  sheetTitle: string;
  sheetCaption: string;
  pinLabel: string;
  intervalLabel: string;
  activateLabel: string;
  greetingSub: string;
  gradientColors: [string, string, string];
};

export const DISGUISES: Record<DisguiseKey, DisguiseConfig> = {
  sos: {
    isActive: false,
    label: 'SOS',
    caption: 'Pressione e segure',
    holdCaption: 'Segure firme...',
    buttonColor: '#E11D48',
    appName: 'GuardaEla',
    tabTitle: 'Início',
    heroTitle: 'Proteção pronta',
    heroSub: 'Tudo configurado. Segure o botão para ativar.',
    heroPill1: 'contatos prontos',
    heroPill2: 'GPS pronto',
    tile1: 'Contatos',
    tile2: 'Evidências',
    tile3: 'Histórico',
    sheetTitle: 'Ativar emergência',
    sheetCaption: 'PIN protege contra encerramento acidental.',
    pinLabel: 'PIN DE ENCERRAMENTO',
    intervalLabel: 'INTERVALO DE CHECKPOINT',
    activateLabel: 'Ativar',
    greetingSub: 'Tudo tranquilo? O botão está pronto.',
    gradientColors: ['#E11D48', '#C0152F', '#1A0510'],
  },
  pizza: {
    isActive: true,
    label: 'PEDIR',
    caption: 'Segurar para confirmar',
    holdCaption: 'Confirmando...',
    buttonColor: '#E8541A',
    appName: 'QuickPizza',
    tabTitle: 'Pedidos',
    heroTitle: 'Sua pizza favorita',
    heroSub: 'Entrega em até 40 min. Frete grátis acima de R$ 30.',
    heroPill1: 'Restaurantes abertos',
    heroPill2: 'Entrega rápida',
    tile1: 'Cardápio',
    tile2: 'Histórico',
    tile3: 'Favoritos',
    sheetTitle: 'Confirmar pedido',
    sheetCaption: 'Insira seu código de fidelidade para aplicar desconto.',
    pinLabel: 'CÓDIGO DE FIDELIDADE',
    intervalLabel: 'FREQUÊNCIA DE NOTIFICAÇÃO',
    activateLabel: 'Fazer pedido',
    greetingSub: 'Com fome? Peça agora com entrega rápida.',
    gradientColors: ['#E8541A', '#C43D08', '#1A0A05'],
  },
  donuts: {
    isActive: true,
    label: 'PEDIR',
    caption: 'Segurar para confirmar',
    holdCaption: 'Confirmando...',
    buttonColor: '#D63384',
    appName: 'DonutGo',
    tabTitle: 'Pedidos',
    heroTitle: 'Donuts fresquinhos',
    heroSub: 'Preparados na hora. Entrega em 30 minutos.',
    heroPill1: 'Sabores disponíveis',
    heroPill2: 'Entrega hoje',
    tile1: 'Cardápio',
    tile2: 'Histórico',
    tile3: 'Favoritos',
    sheetTitle: 'Confirmar pedido',
    sheetCaption: 'Insira seu código de fidelidade para desconto.',
    pinLabel: 'CÓDIGO DE FIDELIDADE',
    intervalLabel: 'FREQUÊNCIA DE NOTIFICAÇÃO',
    activateLabel: 'Fazer pedido',
    greetingSub: 'Que tal um donut agora? Entrega expressa.',
    gradientColors: ['#D63384', '#A01060', '#130A10'],
  },
  chocolate: {
    isActive: true,
    label: 'PEDIR',
    caption: 'Segurar para confirmar',
    holdCaption: 'Confirmando...',
    buttonColor: '#7B4F3A',
    appName: 'ChocoBox',
    tabTitle: 'Pedidos',
    heroTitle: 'Chocolates artesanais',
    heroSub: 'Seleção premium. Embalagem especial para presente.',
    heroPill1: 'Edições limitadas',
    heroPill2: 'Entrega segura',
    tile1: 'Catálogo',
    tile2: 'Pedidos',
    tile3: 'Presentes',
    sheetTitle: 'Confirmar pedido',
    sheetCaption: 'Insira seu código de membro para desconto exclusivo.',
    pinLabel: 'CÓDIGO DE MEMBRO',
    intervalLabel: 'FREQUÊNCIA DE NOTIFICAÇÃO',
    activateLabel: 'Fazer pedido',
    greetingSub: 'Presenteie alguém especial com chocolate premium.',
    gradientColors: ['#7B4F3A', '#5C3020', '#0D0705'],
  },
  cafe: {
    isActive: true,
    label: 'PEDIR',
    caption: 'Segurar para confirmar',
    holdCaption: 'Preparando...',
    buttonColor: '#5C4033',
    appName: 'CaféRun',
    tabTitle: 'Pedidos',
    heroTitle: 'Seu café perfeito',
    heroSub: 'Grãos selecionados. Pronto em 15 minutos.',
    heroPill1: 'Cafeterias próximas',
    heroPill2: 'Retirada expressa',
    tile1: 'Cardápio',
    tile2: 'Pedidos',
    tile3: 'Pontos',
    sheetTitle: 'Confirmar pedido',
    sheetCaption: 'Insira seu código de fidelidade para pontos duplos.',
    pinLabel: 'CÓDIGO DE FIDELIDADE',
    intervalLabel: 'LEMBRETE DE RETIRADA',
    activateLabel: 'Confirmar pedido',
    greetingSub: 'Café fresquinho esperando por você.',
    gradientColors: ['#5C4033', '#3E2820', '#0A0705'],
  },
};

export const DISGUISE_LABELS: Record<DisguiseKey, string> = {
  sos: 'Nenhum (SOS padrão)',
  pizza: 'Pedir Pizza',
  donuts: 'Pedir Donuts',
  chocolate: 'Pedir Chocolate',
  cafe: 'Pedir Café',
};
