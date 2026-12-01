import "./styles.css";

import React, { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { Landing } from "./pages/Landing.js";

const Ask = lazy(() => import("./pages/Ask.js"));
const Question = lazy(() => import("./pages/Question.js"));
const Inbox = lazy(() => import("./pages/Inbox.js"));
const Cover = lazy(() => import("./pages/Cover.js"));

function route() {
  const p = location.pathname.replace(/\/+$/, "") || "/";
  if (p === "/") return <Landing />;
  if (p === "/ask") return <Ask />;
  if (p === "/try") {
    location.replace("/ask?to=ada");
    return null;
  }
  if (p === "/inbox") return <Inbox />;
  if (p === "/cover") return <Cover />;
  const q = p.match(/^\/q\/(?:0x)?([0-9a-fA-F]{64})$/);
  if (q) return <Question hex={q[1]} />;
  return <Landing notFound />;
}

const root = document.getElementById("root");
if (!root) throw new Error("#root missing");
createRoot(root).render(
  <React.StrictMode>
    <Suspense fallback={<div style={{ minHeight: "100vh" }} />}>{route()}</Suspense>
  </React.StrictMode>,
);
