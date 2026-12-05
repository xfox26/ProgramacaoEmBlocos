import type { BlockGroupId, LevelDefinition } from '../types';

export interface BlockGroupMeta {
  id: BlockGroupId;
  label: string;
  title: string;
  description: string;
  icon: string;
  modeLabel: 'Grade 3D' | '360° Livre';
}

export const BLOCK_GROUP_META: readonly BlockGroupMeta[] = [
  {
    id: 'A',
    label: 'Bloco A',
    title: 'Introdução e Movimento Básico',
    description: 'Sequências lineares, curvas esquerda/direita, pulos e coleta inicial.',
    icon: '🐾',
    modeLabel: 'Grade 3D',
  },
  {
    id: 'B',
    label: 'Bloco B',
    title: 'Loops, Mochila e Depósito',
    description: 'Laços de repetição, loops aninhados e entrega de novelos por cor.',
    icon: '🔁',
    modeLabel: 'Grade 3D',
  },
  {
    id: 'C',
    label: 'Bloco C',
    title: 'Tempo, Furtividade e Caixas',
    description: 'Grama alta, cães de guarda por turno, miar, empurrar/puxar e botões.',
    icon: '🕵️',
    modeLabel: 'Grade 3D',
  },
  {
    id: 'D',
    label: 'Bloco D',
    title: 'Rotinas e Funções',
    description: 'Criar rotinas reutilizáveis para decompor desafios maiores.',
    icon: '🧩',
    modeLabel: 'Grade 3D',
  },
  {
    id: 'E',
    label: 'Bloco E',
    title: 'Sensores e Condicionais',
    description: 'Decisões com se/senão e laços enquanto com sensores do mundo.',
    icon: '🧭',
    modeLabel: 'Grade 3D',
  },
  {
    id: 'F',
    label: 'Bloco F',
    title: 'Variáveis, Argumentos e Retorno',
    description: 'Contadores, parâmetros em funções e valores de retorno.',
    icon: '📦',
    modeLabel: 'Grade 3D',
  },
  {
    id: 'G',
    label: 'Bloco G',
    title: 'Mundo 360° em 3ª Pessoa',
    description: 'Movimento contínuo em graus, câmera em 3ª pessoa e rastro luminoso.',
    icon: '🌀',
    modeLabel: '360° Livre',
  },
];

export interface GroupedMissions {
  meta: BlockGroupMeta;
  levels: LevelDefinition[];
}

/**
 * Agrupa as missões disponíveis respeitando a ordem curricular oficial (Blocos A–G).
 */
export function groupLevelsByBlock(levels: readonly LevelDefinition[]): GroupedMissions[] {
  const byGroup = new Map<BlockGroupId, LevelDefinition[]>();

  for (const meta of BLOCK_GROUP_META) {
    byGroup.set(meta.id, []);
  }

  for (const level of levels) {
    const groupId: BlockGroupId =
      level.blockGroup ?? (level.movementMode === 'free360' ? 'G' : 'A');
    const bucket = byGroup.get(groupId);
    if (bucket) {
      bucket.push(level);
    }
  }

  return BLOCK_GROUP_META.map((meta) => ({
    meta,
    levels: [...(byGroup.get(meta.id) ?? [])].sort((a, b) => a.order - b.order),
  }));
}
