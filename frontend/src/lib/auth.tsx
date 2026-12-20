import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { ApiError, api, getStoredToken, setStoredToken, type User } from "./api";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabasePublicKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY
) as string | undefined;
const useSupabase = Boolean(supabaseUrl && supabasePublicKey);

let supabaseClient: SupabaseClient | null = null;
if (useSupabase && supabaseUrl && supabasePublicKey) {
  supabaseClient = createClient(supabaseUrl, supabasePublicKey);
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  authMode: "supabase" | "local";
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, displayName: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const hydrateUser = useCallback(async () => {
    setLoading(true);
    try {
      if (useSupabase && supabaseClient) {
        const { data } = await supabaseClient.auth.getSession();
        const token = data.session?.access_token ?? null;
        setStoredToken(token);
        if (token) {
          const me = await api.me(token);
          setUser(me);
        } else {
          setUser(null);
        }
      } else {
        const token = getStoredToken();
        if (token) {
          const me = await api.me(token);
          setUser(me);
        } else {
          setUser(null);
        }
      }
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setStoredToken(null);
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void hydrateUser();
  }, [hydrateUser]);

  // Keep Supabase refreshed access tokens synced into localStorage & React state
  useEffect(() => {
    if (!useSupabase || !supabaseClient) return;
    const { data: sub } = supabaseClient.auth.onAuthStateChange((_event, session) => {
      const token = session?.access_token ?? null;
      setStoredToken(token);
      if (!token) {
        setUser(null);
      } else if (_event === "TOKEN_REFRESHED") {
        void api.me(token).then(setUser).catch(() => undefined);
      }
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  // Keep auth state synced across tabs
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === "keepsake_access_token") {
        void hydrateUser();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [hydrateUser]);

  const login = async (email: string, password: string) => {
    if (useSupabase && supabaseClient) {
      const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
      if (error || !data.session) {
        throw new Error(error?.message ?? "Sign in failed");
      }
      setStoredToken(data.session.access_token);
      const me = await api.me(data.session.access_token);
      setUser(me);
      return;
    }

    const res = await api.login({ email, password });
    setStoredToken(res.access_token);
    setUser(res.user);
  };

  const register = async (email: string, password: string, displayName: string) => {
    if (useSupabase && supabaseClient) {
      const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,
        options: { data: { display_name: displayName } },
      });
      if (error) {
        throw new Error(error.message);
      }
      if (!data.session) {
        throw new Error("Please check your email to confirm your account before signing in.");
      }
      setStoredToken(data.session.access_token);
      const me = await api.me(data.session.access_token);
      setUser(me);
      return;
    }

    const res = await api.register({ email, password, display_name: displayName });
    setStoredToken(res.access_token);
    setUser(res.user);
  };

  const logout = async () => {
    if (useSupabase && supabaseClient) {
      await supabaseClient.auth.signOut();
    }
    setStoredToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authMode: useSupabase ? "supabase" : "local",
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
