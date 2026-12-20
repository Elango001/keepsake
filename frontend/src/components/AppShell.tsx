import { BookHeart, LogOut, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";

export function AppShell({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  return (
    <div className="app-shell">
      <header className="app-topbar">
        <div className={`app-topbar-inner ${wide ? "app-topbar-inner-wide" : ""}`}>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <Link to="/" className="pmt-brand">
              <span className="pmt-brand-icon" style={{ width: 34, height: 34 }}>
                <BookHeart size={18} />
              </span>
              Keepsake
            </Link>

            <Link
              to="/dashboard"
              className={`app-nav-pill ${location.pathname.startsWith("/dashboard") || location.pathname.startsWith("/books") ? "active" : ""}`}
            >
              <Sparkles size={14} /> My memory books
            </Link>
          </div>

          {user && (
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <span style={{ fontSize: 14, color: "rgba(255, 248, 238, 0.85)", fontWeight: 600 }}>
                Hi, {user.display_name}
              </span>
              <button
                type="button"
                className="btn btn-logout"
                onClick={handleLogout}
              >
                <LogOut size={15} /> Log out
              </button>
            </div>
          )}
        </div>
      </header>
      <main className={`app-main ${wide ? "app-main-wide" : ""}`}>{children}</main>
    </div>
  );
}
