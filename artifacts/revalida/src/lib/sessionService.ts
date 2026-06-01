import { supabase } from "@/lib/supabase";
import { inferArea } from "@/lib/gamificationStorage";
import type { SavedSession } from "@/contexts/TrainingContext";

export interface SessionRow {
  id: string;
  user_id: string;
  parceiro_nome: string;
  checklist_nome: string;
  area: string | null;
  papel: "medico" | "paciente";
  nota: number;
  ended_at: string;
}

function rowToSavedSession(row: SessionRow): SavedSession {
  return {
    id: row.id,
    partnerName: row.parceiro_nome,
    role: row.papel,
    checklistId: "",
    checklistTitle: row.checklist_nome,
    tempoMin: 10,
    notaTotal: row.nota,
    notaMaxima: 10,
    endedAt: row.ended_at,
  };
}

function nota10(s: SavedSession): number {
  if (s.notaMaxima <= 0) return 0;
  return Math.round((s.notaTotal / s.notaMaxima) * 10 * 100) / 100;
}

export async function fetchSessions(userId: string): Promise<SavedSession[]> {
  const { data, error } = await supabase
    .from("sessions")
    .select("*")
    .eq("user_id", userId)
    .order("ended_at", { ascending: false })
    .limit(200);

  if (error) {
    console.warn("[sessionService] fetchSessions error:", error.message);
    throw new Error(error.message);
  }

  return ((data ?? []) as SessionRow[]).map(rowToSavedSession);
}

export async function saveSession(
  s: SavedSession,
  userId: string,
): Promise<boolean> {
  // Determina a área a partir do campo grande_area do checklist (fonte autoritativa).
  // Fallback: inferência por palavras-chave no título (para sessões antigas sem checklistId).
  let area: string | null = null;
  if (s.checklistId) {
    const { data } = await supabase
      .from("checklists")
      .select("grande_area")
      .eq("id", s.checklistId)
      .maybeSingle();
    area = (data as { grande_area: string } | null)?.grande_area ?? null;
  }
  if (!area) area = inferArea(s.checklistTitle);

  const row: SessionRow = {
    id: s.id,
    user_id: userId,
    parceiro_nome: s.partnerName,
    checklist_nome: s.checklistTitle,
    area,
    papel: s.role,
    nota: nota10(s),
    ended_at: s.endedAt,
  };

  const { error } = await supabase.from("sessions").upsert(row, {
    onConflict: "id",
    ignoreDuplicates: false,
  });

  if (error) {
    console.warn("[sessionService] saveSession error:", error.message);
    return false;
  }
  return true;
}
