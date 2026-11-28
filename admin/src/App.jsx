import { useEffect, useState } from "react";
import Navbar from "./components/Navbar/Navbar";
import Sidebar from "./components/Sidebar/Sidebar";
import { Routes, Route } from "react-router-dom";
import Add from "./pages/Add/Add";
import List from "./pages/List/List";
import Orders from "./pages/Orders/Orders";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import axios from "axios";
export default function App() {
  const url = import.meta.env.VITE_API_URL || "http://localhost:4000";
  const [token, setToken] = useState(
    () => sessionStorage.getItem("adminToken") || "",
  );
  const [error, setError] = useState("");
  useEffect(() => {
    const expired = () => {
      sessionStorage.removeItem("adminToken");
      setToken("");
      setError("Session expired. Sign in again.");
    };
    window.addEventListener("admin-session-expired", expired);
    return () => window.removeEventListener("admin-session-expired", expired);
  }, []);
  async function login(event) {
    event.preventDefault();
    setError("");
    const fields = new FormData(event.currentTarget);
    try {
      const { data } = await axios.post(url + "/api/user/login", {
        email: fields.get("email"),
        password: fields.get("password"),
      });
      if (data.role !== "admin")
        throw Error("This account is not an administrator");
      sessionStorage.setItem("adminToken", data.token);
      setToken(data.token);
    } catch (e) {
      setError(e.response?.data?.message || e.message);
    }
  }
  if (!token)
    return (
      <main style={{ maxWidth: 400, margin: "80px auto" }}>
        <h1>Administrator sign in</h1>
        <p>
          Register a customer account, then promote it using the local
          create-admin command.
        </p>
        <form onSubmit={login}>
          <label>
            Email
            <input name="email" type="email" required autoComplete="username" />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              required
              autoComplete="current-password"
            />
          </label>
          <button>Sign in</button>
          <p role="alert">{error}</p>
        </form>
      </main>
    );
  return (
    <div>
      <ToastContainer />
      <Navbar />
      <button
        onClick={() => {
          sessionStorage.removeItem("adminToken");
          setToken("");
        }}
      >
        Sign out
      </button>
      <hr />
      <div className="app-content">
        <Sidebar />
        <Routes>
          <Route path="/add" element={<Add url={url} />} />
          <Route path="/list" element={<List url={url} />} />
          <Route path="/orders" element={<Orders url={url} />} />
        </Routes>
      </div>
    </div>
  );
}
