import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import type { User as SupabaseUser } from "@supabase/supabase-js";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import {
  updateProfile as updateProfileService,
  type Profile,
} from "@/lib/profileService";

export type UserRole = "admin" | "student";

export interface User {
  id: string;
  email: string;
  name: string;
  displayName?: string;
  avatarUrl?: string;
  role: UserRole;
  birthDate?: string;
  country?: string;
  cityUf?: string;
  phone?: string;
  createdAt: string;
}

export type RegisterData = Partial<User> & { senha?: string };

interface AuthContextType {
  user: User | null;
  profile: Profile | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isLoading: boolean;
  login: (email: string, senha: string) => Promise<boolean>;
  register: (data: RegisterData) => Promise<boolean>;
  logout: () => Promise<void>;
  reloadProfile: () => Promise<void>;
  updateProfile: (changes: Partial<Pick<Profile, "name" | "display_name" | "country" | "city_uf" | "phone" | "birth_date" | "avatar_url">>) => Promise<boolean>;
  profileNetworkError: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function supabaseUserToUser(sbUser: SupabaseUser, p: Profile | null): User {
  const meta = (sbUser.user_metadata ?? {}) as Record<string, unknown>;
  if (p) {
    return {
      id: p.id,
      email: p.email,
      name: p.name,
      displayName: p.display_name ?? undefined,
      avatarUrl: p.avatar_url ?? undefined,
      role: p.is_admin ? "admin" : "student",
      birthDate: p.birth_date ?? undefined,
      country: p.country ?? undefined,
      cityUf: p.city_uf ?? undefined,
      phone: p.phone ?? undefined,
      createdAt: p.created_at,
    };
  }
  const name =
    (meta.name as string | undefined) ||
    (sbUser.email ? sbUser.email.split("@")[0] : "Usuário");
  return {
    id: sbUser.id,
    email: sbUser.email ?? "",
    name,
    displayName: (meta.display_name as string | undefined) ?? undefined,
    role: sbUser.email === "admin@revalida.com" ? "admin" : "student",
    birthDate: (meta.birth_date as string | undefined) ?? undefined,
    country: (meta.country as string | undefined) ?? undefined,
    cityUf: (meta.city_uf as string | undefined) ?? undefined,
    phone: (meta.phone as string | undefined) ?? undefined,
    createdAt: sbUser.created_at,
  };
}

function friendlyAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login")) return "E-mail ou senha inválidos";
  if (m.includes("email not confirmed")) return "Confirme seu e-mail antes de entrar";
  if (m.includes("user already registered") || m.includes("already been registered"))
    return "Este e-mail já está em uso";
  if (m.includes("password should be")) return "A senha deve ter ao menos 6 caracteres";
  if (m.includes("rate limit")) return "Muitas tentativas. Aguarde alguns segundos.";
  return message;
}

async function loadProfileFromDb(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .single();
  if (error) {
    if (import.meta.env.DEV) console.warn("[Auth] erro ao buscar profile:", error.message);
    return null;
  }
  return data as Profile | null;
}

async function createProfileInDb(sbUser: SupabaseUser): Promise<Profile | null> {
  const meta = (sbUser.user_metadata ?? {}) as Record<string, unknown>;
  const name =
    (meta.name as string | undefined) ||
    (sbUser.email ? sbUser.email.split("@")[0] : "Usuário");
  const { data, error } = await supabase
    .from("profiles")
    .insert({
      id: sbUser.id,
      email: sbUser.email ?? "",
      name,
      display_name: (meta.display_name as string | undefined) ?? null,
      birth_date: (meta.birth_date as string | undefined) ?? null,
      country: (meta.country as string | undefined) ?? null,
      city_uf: (meta.city_uf as string | undefined) ?? null,
      phone: (meta.phone as string | undefined) ?? null,
      is_admin: sbUser.email === "admin@revalida.com",
    })
    .select()
    .single();
  if (error) {
    if (import.meta.env.DEV) console.warn("[Auth] erro ao criar profile:", error.message);
    return null;
  }
  return data as Profile | null;
}

async function updateStreakInDb(profile: Profile): Promise<Profile> {
  const today = new Date().toISOString().slice(0, 10);
  if (profile.last_login_date === today) return profile;
  let newStreak = 1;
  if (profile.last_login_date) {
    const prev = new Date(profile.last_login_date + "T00:00:00").getTime();
    const now = new Date(today + "T00:00:00").getTime();
    const delta = Math.round((now - prev) / 86_400_000);
    if (delta === 1) newStreak = (profile.streak_atual ?? 0) + 1;
  }
  const { data, error } = await supabase
    .from("profiles")
    .update({ streak_atual: newStreak, last_login_date: today, updated_at: new Date().toISOString() })
    .eq("id", profile.id)
    .select()
    .single();
  if (error) {
    if (import.meta.env.DEV) console.warn("[Auth] erro ao atualizar streak:", error.message);
    return profile;
  }
  return (data as Profile) ?? profile;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [sbUser, setSbUser] = useState<SupabaseUser | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [profileNetworkError, setProfileNetworkError] = useState(false);

  const loadProfile = useCallback(async (u: SupabaseUser): Promise<Profile | null> => {
    setProfileNetworkError(false);
    try {
      let p = await loadProfileFromDb(u.id);

      if (!p) {
        p = await createProfileInDb(u);
      }

      if (p) {
        p = await updateStreakInDb(p);
        setProfile(p);
        return p;
      }

      return null;
    } catch (e) {
      if (import.meta.env.DEV) console.warn("[Auth] erro inesperado em loadProfile:", e);
      setProfileNetworkError(true);
      return null;
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setIsLoading(false);
      return;
    }

    const init = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const u = session?.user ?? null;
        setSbUser(u);

        if (u) {
          await loadProfile(u);
        }
      } catch (e) {
        if (import.meta.env.DEV) console.warn("[Auth] erro em init:", e);
      } finally {
        setIsLoading(false);
      }
    };

    init();

    const { data: sub } = supabase.auth.onAuthStateChange(async (_event, session) => {
      const u = session?.user ?? null;
      setSbUser(u);
      if (!u) {
        setProfile(null);
      }
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const login = async (email: string, senha: string): Promise<boolean> => {
    if (!isSupabaseConfigured) {
      toast.error("Supabase não configurado");
      return false;
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password: senha,
    });
    if (error) {
      toast.error(friendlyAuthError(error.message));
      return false;
    }
    if (!data.session) {
      toast.error("Sessão não criada. Verifique seu e-mail e tente novamente.");
      return false;
    }
    const u = data.session.user;
    setSbUser(u);
    const p = await loadProfile(u);
    const nome = p?.display_name || p?.name.split(" ")[0] || u.email?.split("@")[0] || "Doutor";
    toast.success(`Bem-vindo de volta, ${nome}!`);
    return true;
  };

  const register = async (data: RegisterData): Promise<boolean> => {
    if (!isSupabaseConfigured) {
      toast.error("Supabase não configurado");
      return false;
    }
    if (!data.email || !data.senha || !data.name) {
      toast.error("Preencha nome, e-mail e senha");
      return false;
    }
    const { data: signed, error } = await supabase.auth.signUp({
      email: data.email.trim(),
      password: data.senha,
      options: {
        data: {
          name: data.name,
          display_name: data.displayName ?? null,
          birth_date: data.birthDate ?? null,
          country: data.country ?? null,
          city_uf: data.cityUf ?? null,
          phone: data.phone ?? null,
        },
      },
    });
    if (error) {
      toast.error(friendlyAuthError(error.message));
      return false;
    }
    if (!signed.session) {
      toast.success("Conta criada! Verifique seu e-mail para confirmar e entrar.");
      return false;
    }
    const u = signed.session.user;
    setSbUser(u);
    await loadProfile(u);
    toast.success("Conta criada com sucesso!");
    return true;
  };

  const logout = async () => {
    await supabase.auth.signOut();
    setSbUser(null);
    setProfile(null);
  };

  const reloadProfile = useCallback(async () => {
    if (!sbUser) return;
    const p = await loadProfileFromDb(sbUser.id);
    if (p) setProfile(p);
  }, [sbUser]);

  const updateProfile = async (
    changes: Partial<Pick<Profile, "name" | "display_name" | "country" | "city_uf" | "phone" | "birth_date" | "avatar_url">>,
  ): Promise<boolean> => {
    if (!sbUser) return false;
    const updated = await updateProfileService(sbUser.id, changes);
    if (!updated) {
      toast.error("Não foi possível atualizar o perfil");
      return false;
    }
    setProfile(updated);
    return true;
  };

  const user: User | null = sbUser ? supabaseUserToUser(sbUser, profile) : null;
  const isAuthenticated = !!sbUser;
  const isAdmin = !!(profile?.is_admin ?? (user?.role === "admin"));

  const value: AuthContextType = {
    user,
    profile,
    isAuthenticated,
    isAdmin,
    isLoading,
    login,
    register,
    logout,
    reloadProfile,
    updateProfile,
    profileNetworkError,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
