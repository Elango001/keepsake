import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./lib/auth";
import { AuthPage } from "./pages/AuthPage";
import { BookStudioPage } from "./pages/BookStudioPage";
import { DashboardPage } from "./pages/DashboardPage";
import { InviteBookPage } from "./pages/InviteBookPage";
import { LandingPage } from "./pages/LandingPage";

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/books/:bookId" element={<BookStudioPage />} />
          <Route path="/b/:inviteToken" element={<InviteBookPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
