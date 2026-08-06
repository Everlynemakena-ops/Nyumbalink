import { NavLink, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./AuthContext.jsx";
import { ToastProvider } from "./ToastContext.jsx";
import AgentPortalPage from "./pages/AgentPortalPage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import ProfilePage from "./pages/ProfilePage.jsx";
import PropertyDetailPage from "./pages/PropertyDetailPage.jsx";
import PropertyListPage from "./pages/PropertyListPage.jsx";
import RegisterPage from "./pages/RegisterPage.jsx";
import SavedPropertiesPage from "./pages/SavedPropertiesPage.jsx";

function NavAuth() {
  const { user, logout, loading } = useAuth();

  if (loading) return null;

  if (user) {
    return (
      <div className="nav-auth">
        {user.is_agent && (
          <NavLink to="/agent" className="nav-agent-link">
            Agent Portal
          </NavLink>
        )}
        <span className="nav-user">
          Hi, <NavLink to="/profile">{user.username}</NavLink>
        </span>
        <button className="nav-logout" onClick={logout}>
          Log out
        </button>
      </div>
    );
  }

  return (
    <div className="nav-auth">
      <NavLink to="/login">Log in</NavLink>
      <NavLink to="/register" className="nav-cta">
        Sign up
      </NavLink>
    </div>
  );
}

function AppShell() {
  return (
    <div className="app">
      <header className="topbar">
        <NavLink to="/" className="brand">
          🏠 NestFinder
        </NavLink>
        <nav>
          <NavLink to="/saved">Saved</NavLink>
        </nav>
        <NavAuth />
      </header>

      <main>
        <Routes>
          <Route path="/" element={<PropertyListPage />} />
          <Route path="/properties/:id" element={<PropertyDetailPage />} />
          <Route path="/saved" element={<SavedPropertiesPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/agent" element={<AgentPortalPage />} />
          <Route path="/profile" element={<ProfilePage />} />
        </Routes>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <AppShell />
      </ToastProvider>
    </AuthProvider>
  );
}
