/**
 * achievementService.ts
 *
 * CRUD para as tabelas `achievements` e `user_achievements` (Supabase).
 *
 * NÃO substitui nem remove:
 *  - ACHIEVEMENTS[] / isAchievementUnlocked() em gamificationStorage.ts
 *  - O comportamento atual de Conquistas.tsx
 *
 * Infraestrutura para FASE MEDALHAS 1. O unlock automático e a
 * integração com Conquistas.tsx ocorrerão na FASE MEDALHAS 2.
 */

import { supabase } from "./supabase";

// ── Tipos ──────────────────────────────────────────────────────────────────────

export type AchievementTierDb = "bronze" | "prata" | "ouro" | "platina";

export type DbAchievement = {
  id:                 string;
  slug:               string;
  title:              string;
  description:        string;
  tier:               AchievementTierDb;
  icon:               string | null;
  color:              string | null;
  required_streak:    number | null;
  required_stations:  number | null;
  required_average:   number | null;
  is_active:          boolean;
  created_at:         string;
  updated_at:         string;
};

export type DbUserAchievement = {
  id:             string;
  user_id:        string;
  achievement_id: string;
  unlocked_at:    string;
};

export type AchievementInput = Omit<DbAchievement, "id" | "created_at" | "updated_at">;

// ── Achievements ───────────────────────────────────────────────────────────────

/**
 * Lista todas as medalhas ativas do catálogo.
 * Ordenadas por tier (bronze → platina) e depois por título.
 */
export async function fetchAchievements(): Promise<DbAchievement[]> {
  const { data, error } = await supabase
    .from("achievements")
    .select("*")
    .eq("is_active", true)
    .order("tier",  { ascending: true })
    .order("title", { ascending: true });

  if (error) throw error;
  return (data ?? []) as DbAchievement[];
}

/**
 * Lista todas as medalhas (ativas e inativas).
 * Uso exclusivo: painel admin (FASE MEDALHAS 3).
 */
export async function fetchAllAchievements(): Promise<DbAchievement[]> {
  const { data, error } = await supabase
    .from("achievements")
    .select("*")
    .order("tier",  { ascending: true })
    .order("title", { ascending: true });

  if (error) throw error;
  return (data ?? []) as DbAchievement[];
}

// ── User Achievements ──────────────────────────────────────────────────────────

/**
 * Retorna as medalhas desbloqueadas de um usuário, com dados da medalha joinados.
 * Ordenadas da mais recente para a mais antiga.
 */
export async function fetchUserAchievements(
  userId: string,
): Promise<(DbUserAchievement & { achievement: DbAchievement })[]> {
  const { data, error } = await supabase
    .from("user_achievements")
    .select("*, achievement:achievements(*)")
    .eq("user_id", userId)
    .order("unlocked_at", { ascending: false });

  if (error) throw error;
  return (data ?? []) as unknown as (DbUserAchievement & { achievement: DbAchievement })[];
}

/**
 * Desbloqueia uma medalha para o usuário.
 * Usa ON CONFLICT DO NOTHING (ignora se já desbloqueada).
 * Idêntico ao padrão de unlockTitle() em titleService.ts.
 */
export async function unlockAchievement(
  userId:        string,
  achievementId: string,
): Promise<void> {
  const { error } = await supabase
    .from("user_achievements")
    .insert({ user_id: userId, achievement_id: achievementId });

  // 23505 = unique_violation — medalha já desbloqueada, silenciar
  if (error && !String(error.code ?? "").startsWith("23505")) throw error;
}

/**
 * Retorna contagens de desbloqueios por medalha.
 * Uso: painel admin (FASE MEDALHAS 3).
 *
 * Retorna mapa achievementId → count.
 */
export async function fetchAchievementCounts(): Promise<Map<string, number>> {
  const { data, error } = await supabase
    .from("user_achievements")
    .select("achievement_id");

  if (error) throw error;

  const map = new Map<string, number>();
  for (const row of (data ?? []) as { achievement_id: string }[]) {
    map.set(row.achievement_id, (map.get(row.achievement_id) ?? 0) + 1);
  }
  return map;
}
