import { createContext, useContext, useEffect, useState } from "react";
import { fetchMe, loginUser, registerUser } from "./api.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem("nestfinder_token"));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    fetchMe()
      .then(setUser)
      .catch(() => {
        localStorage.removeItem("nestfinder_token");
        setToken(null);
      })
      .finally(() => setLoading(false));
  }, [token]);

  const login = async (username, password) => {
    const data = await loginUser({ username, password });
    localStorage.setItem("nestfinder_token", data.token);
    setToken(data.token);
    setUser(data.user);
  };

  const register = async (username, email, password, extra = {}) => {
    const data = await registerUser({ username, email, password, ...extra });
    if (data.token) {
      localStorage.setItem("nestfinder_token", data.token);
      setToken(data.token);
      setUser(data.user);
    }
    return data; // caller checks data.pending to know whether login happened
  };

  const refreshUser = async () => {
    if (!token) return;
    const me = await fetchMe();
    setUser(me);
    return me;
  };

  const applyNewToken = (newToken) => {
    localStorage.setItem("nestfinder_token", newToken);
    setToken(newToken);
  };

  const logout = () => {
    localStorage.removeItem("nestfinder_token");
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout, refreshUser, applyNewToken }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
