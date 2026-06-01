import { supabase } from "@/lib/supabase";
import type { Checklist, ImpressoItem, PepBlock } from "@/lib/checklistStorage";

type DbChecklist = {
  id: string;
  user_id: string;
  title: string;
  grande_area: string;
  subarea: string;
  cenario_atuacao: string;
  descricao_caso: string;
  tarefas: string;
  impressos: ImpressoItem[];
  roteiro_paciente: string;
  pep_blocks: PepBlock[];
  created_at: string;
  updated_at: string;
};

function toChecklist(row: DbChecklist): Checklist {
  return {
    id: row.id,
    title: row.title,
    grandeArea: row.grande_area,
    subarea: row.subarea,
    cenarioAtuacao: row.cenario_atuacao,
    descricaoCaso: row.descricao_caso,
    tarefas: row.tarefas,
    impressos: (row.impressos as ImpressoItem[]) ?? [],
    roteiroPaciente: row.roteiro_paciente,
    pepBlocks: (row.pep_blocks as PepBlock[]) ?? [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toDbPayload(cl: Checklist, userId: string) {
  return {
    user_id: userId,
    title: cl.title.trim() || "Checklist sem título",
    grande_area: cl.grandeArea,
    subarea: cl.subarea,
    cenario_atuacao: cl.cenarioAtuacao,
    descricao_caso: cl.descricaoCaso,
    tarefas: cl.tarefas,
    impressos: cl.impressos,
    roteiro_paciente: cl.roteiroPaciente,
    pep_blocks: cl.pepBlocks,
  };
}

/** Lista todos os checklists — qualquer usuário autenticado pode ler. */
export async function listAllChecklists(): Promise<Checklist[]> {
  const { data, error } = await supabase
    .from("checklists")
    .select("*")
    .order("updated_at", { ascending: false });

  if (error) throw new Error(error.message);
  return (data as DbChecklist[]).map(toChecklist);
}

/** Busca um checklist por ID. */
export async function getChecklistById(id: string): Promise<Checklist | null> {
  const { data, error } = await supabase
    .from("checklists")
    .select("*")
    .eq("id", id)
    .single();

  if (error) {
    if (error.code === "PGRST116") return null; // not found
    throw new Error(error.message);
  }
  return toChecklist(data as DbChecklist);
}

/** Cria um checklist novo. */
export async function createChecklist(
  userId: string,
  cl: Checklist,
): Promise<Checklist> {
  const { data, error } = await supabase
    .from("checklists")
    .insert({ id: cl.id || undefined, ...toDbPayload(cl, userId) })
    .select()
    .single();

  if (error) throw new Error(error.message);
  return toChecklist(data as DbChecklist);
}

/** Atualiza um checklist existente. */
export async function updateChecklist(
  id: string,
  userId: string,
  cl: Checklist,
): Promise<Checklist> {
  const { data, error } = await supabase
    .from("checklists")
    .update(toDbPayload(cl, userId))
    .eq("id", id)
    .eq("user_id", userId)
    .select()
    .single();

  if (error) throw new Error(error.message);
  return toChecklist(data as DbChecklist);
}

/** Exclui um checklist. Só o dono pode excluir. */
export async function deleteChecklistById(
  id: string,
  userId: string,
): Promise<void> {
  const { error } = await supabase
    .from("checklists")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);

  if (error) throw new Error(error.message);
}
