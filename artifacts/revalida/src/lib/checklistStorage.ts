// Tipos do módulo de Checklists — mantidos aqui para compatibilidade com imports existentes.
// O armazenamento foi migrado para Supabase; use src/lib/checklistService.ts para CRUD.

export type ImpressoItem = {
  id: string;
  titulo: string;
  tipo: "texto" | "imagem";
  conteudo: string;
};

export type PepBlock = {
  id: string;
  titulo: string;
  texto: string;
  scoreAdequado: number;
  scoreParcial: number;
};

export type Checklist = {
  id: string;
  title: string;
  grandeArea: string;
  subarea: string;
  cenarioAtuacao: string;
  descricaoCaso: string;
  tarefas: string;
  impressos: ImpressoItem[];
  roteiroPaciente: string;
  pepBlocks: PepBlock[];
  createdAt: string;
  updatedAt: string;
};
