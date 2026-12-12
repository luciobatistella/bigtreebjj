"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const reason = new URL(window.location.href).searchParams.get("error");
    if (reason === "configuration") {
      setMessage("O login editorial ainda não foi configurado neste servidor.");
    }
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setState("loading");
    setMessage("");

    try {
      const response = await fetch("/api/admin/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
        cache: "no-store"
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error ?? "Não foi possível entrar.");
      }

      const requestedNext =
        new URL(window.location.href).searchParams.get("next") ?? "/admin";
      const nextPath =
        requestedNext.startsWith("/admin") && requestedNext !== "/admin/login"
          ? requestedNext
          : "/admin";
      router.replace(nextPath);
      router.refresh();
    } catch (error) {
      setState("error");
      setMessage(error instanceof Error ? error.message : "Não foi possível entrar.");
    }
  };

  return (
    <main className="admin-login-card">
      <Link className="tbt-admin-brand admin-login-brand" href="/">
        <span className="tbt-admin-seal"><span>TBT</span></span>
        <span>
          <strong>The Big Tree</strong>
          <small>Núcleo editorial</small>
        </span>
      </Link>

      <header className="admin-login-title">
        <div className="admin-eyebrow" style={{ justifyContent: "center" }}>Acesso protegido</div>
        <h1>Área de curadoria</h1>
        <p>
          Revise linhagens, documentos e solicitações com uma conta editorial autorizada.
        </p>
      </header>

      <form className="admin-login-form" onSubmit={submit}>
        <label className="admin-field">
          E-mail
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="username"
            inputMode="email"
            autoCapitalize="none"
            required
          />
        </label>
        <label className="admin-field">
          Senha
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            required
          />
        </label>
        {message ? <p className="admin-form-error" role="alert">{message}</p> : null}
        <button className="admin-button" type="submit" disabled={state === "loading"}>
          {state === "loading" ? "Validando…" : "Entrar no acervo"}
        </button>
      </form>
      <p className="admin-login-note">
        Sessão protegida por cookie seguro. Nenhuma senha é armazenada neste navegador.
      </p>
    </main>
  );
}
