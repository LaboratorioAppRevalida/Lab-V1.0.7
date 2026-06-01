import { supabase } from "@/lib/supabase";

export type RatingResult = {
  ok: boolean;
  newAvg: number | null;
};

/**
 * Submete uma avaliação de 0-5 estrelas para um parceiro de estação.
 * Usa session_id + rater_id como chave única (evita duplicidade por sessão).
 * Após inserção, recalcula e persiste a média no perfil do avaliado.
 */
export async function submitRating(
  sessionId: string,
  raterId: string,
  ratedId: string,
  rating: number,
): Promise<RatingResult> {
  const clampedRating = Math.min(5, Math.max(0, Math.round(rating)));

  const { error: insertErr } = await supabase.from("session_ratings").upsert(
    {
      session_id: sessionId,
      rater_id: raterId,
      rated_id: ratedId,
      rating: clampedRating,
    },
    { onConflict: "session_id,rater_id" },
  );

  if (insertErr) {
    console.warn("[ratingService] submitRating error:", insertErr.message);
    return { ok: false, newAvg: null };
  }

  const { data: allRatings, error: fetchErr } = await supabase
    .from("session_ratings")
    .select("rating")
    .eq("rated_id", ratedId);

  if (fetchErr || !allRatings || allRatings.length === 0) {
    return { ok: true, newAvg: null };
  }

  const avg =
    (allRatings as { rating: number }[]).reduce((sum, r) => sum + r.rating, 0) /
    allRatings.length;
  const roundedAvg = Math.round(avg * 100) / 100;

  await supabase
    .from("profiles")
    .update({
      avg_rating: roundedAvg,
      rating_count: allRatings.length,
      updated_at: new Date().toISOString(),
    })
    .eq("id", ratedId);

  return { ok: true, newAvg: roundedAvg };
}

/**
 * Busca a média de avaliação de um usuário.
 */
export async function fetchUserAvgRating(userId: string): Promise<number> {
  const { data, error } = await supabase
    .from("profiles")
    .select("avg_rating")
    .eq("id", userId)
    .maybeSingle();

  if (error || !data) return 0;
  return (data.avg_rating as number | null) ?? 0;
}

/**
 * Busca avg_rating de múltiplos usuários em lote (usado em UsuariosLista).
 */
export async function fetchBatchRatings(
  userIds: string[],
): Promise<Record<string, number>> {
  if (userIds.length === 0) return {};
  const { data, error } = await supabase
    .from("profiles")
    .select("id, avg_rating")
    .in("id", userIds);

  if (error || !data) return {};
  const result: Record<string, number> = {};
  for (const row of data as { id: string; avg_rating: number | null }[]) {
    result[row.id] = row.avg_rating ?? 0;
  }
  return result;
}
