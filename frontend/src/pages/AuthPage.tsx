import { ArrowLeft, BookHeart } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";

export function AuthPage() {
  const { user, loading, login, register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextPath = searchParams.get("next") || "/dashboard";
  const initialMode = searchParams.get("mode") === "register" ? "register" : "login";

  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestLogin, setSuggestLogin] = useState(false);

  // If the user is already authenticated, send them straight to their destination.
  useEffect(() => {
    if (!loading && user) {
      navigate(nextPath, { replace: true });
    }
  }, [loading, user, navigate, nextPath]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuggestLogin(false);
    setSubmitting(true);
    try {
      if (mode === "register") {
        await register(email.trim(), password, displayName.trim());
      } else {
        await login(email.trim(), password);
      }
      navigate(nextPath, { replace: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Authentication failed";
      const alreadyExists =
        mode === "register" &&
        ((err instanceof ApiError && err.status === 409) || /already registered|already exists/i.test(message));
      if (alreadyExists) {
        setError("An account with this email already exists.");
        setSuggestLogin(true);
      } else {
        setError(message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <p style={{ margin: 0, color: "var(--muted)" }}>Checking your session...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <Link to="/" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, color: "var(--muted)" }}>
            <ArrowLeft size={14} /> Home
          </Link>
          <span className="badge badge-accent">Free account</span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Link to="/" className="pmt-brand" style={{ color: "var(--ink)" }}>
            <span className="pmt-brand-icon" style={{ width: 34, height: 34 }}>
              <BookHeart size={18} />
            </span>
            Keepsake
          </Link>
        </div>

        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 600 }}>
            {mode === "login" ? "Welcome back — sign in" : "Create your free account"}
          </h1>
          <p style={{ margin: "6px 0 0", fontSize: 14, color: "var(--muted)" }}>
            Reading shared books never needs a login. Sign in to create books or add your memories.
          </p>
        </div>

        <div className="segmented segmented-2">
          <button
            type="button"
            className={`segmented-btn ${mode === "login" ? "active" : ""}`}
            onClick={() => {
              setMode("login");
              setError(null);
              setSuggestLogin(false);
            }}
          >
            Sign in
          </button>
          <button
            type="button"
            className={`segmented-btn ${mode === "register" ? "active" : ""}`}
            onClick={() => {
              setMode("register");
              setError(null);
              setSuggestLogin(false);
            }}
          >
            Create account
          </button>
        </div>

        {error && (
          <div className="alert-error" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <span>{error}</span>
            {suggestLogin && (
              <button
                type="button"
                className="btn btn-secondary"
                style={{ alignSelf: "flex-start", height: 34 }}
                onClick={() => {
                  setMode("login");
                  setError(null);
                  setSuggestLogin(false);
                }}
              >
                Sign in with {email} instead
              </button>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {mode === "register" && (
            <label className="field">
              <span className="field-label">Your name</span>
              <input
                className="input"
                type="text"
                autoComplete="name"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g., Maya Nair"
              />
            </label>
          )}

          <label className="field">
            <span className="field-label">Email address</span>
            <input
              className="input"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </label>

          <label className="field">
            <span className="field-label">Password</span>
            <input
              className="input"
              type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              required
              minLength={mode === "register" ? 8 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === "register" ? "At least 8 characters" : "Enter your password"}
            />
          </label>

          <button className="btn btn-accent" type="submit" disabled={submitting} style={{ marginTop: 4, height: 44 }}>
            {submitting ? "Please wait..." : mode === "login" ? "Sign in & continue" : "Create free account"}
          </button>
        </form>
      </div>
    </div>
  );
}
