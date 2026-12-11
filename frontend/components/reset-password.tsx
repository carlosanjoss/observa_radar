"use client";
import { useState } from "react";
import { post } from "@/lib/api";
import { Button } from "./ui/button";
export default function ResetPassword() {
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);
  return (
    <main className="loading-screen account-recovery" id="main-content" data-route="/reset-password" tabIndex={-1}>
      <section
        className="panel detail-panel"
        style={{ width: 420, maxWidth: "90vw" }}
      >
        <h1>Redefinir senha</h1>
        <p>Defina uma nova senha para seu acesso ao Radar.</p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const token = new URLSearchParams(window.location.search).get(
                "token",
              );
              await post("/auth/reset-password", {
                token,
                new_password: password,
              });
              setDone(true);
              setMessage("Senha redefinida. Entre com sua nova senha.");
            } catch (e: any) {
              setMessage(e.message);
            }
          }}
        >
          <label className="field">
            Nova senha
            <input
              type="password"
              minLength={12}
              required
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {message && <p role="status">{message}</p>}
          {done ? (
            <a href="/login">Voltar ao login →</a>
          ) : (
            <Button type="submit">Salvar nova senha</Button>
          )}
        </form>
      </section>
    </main>
  );
}
