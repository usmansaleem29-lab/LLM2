"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import Message from "./Message";

const STORAGE_KEY = "groq-chat-v1";

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function makeChat(model) {
  return { id: newId(), title: "New chat", messages: [], model, updatedAt: Date.now() };
}

export default function Chat({ models, defaultModel }) {
  const [chats, setChats] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [ready, setReady] = useState(false);

  const abortRef = useRef(null);
  const bottomRef = useRef(null);
  const textareaRef = useRef(null);

  // Load saved chats once on the client.
  useEffect(() => {
    let loaded = [];
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) loaded = JSON.parse(raw);
    } catch {
      loaded = [];
    }
    if (!Array.isArray(loaded) || loaded.length === 0) {
      const first = makeChat(defaultModel);
      setChats([first]);
      setActiveId(first.id);
    } else {
      setChats(loaded);
      setActiveId(loaded[0].id);
    }
    setReady(true);
  }, [defaultModel]);

  // Persist chats.
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(chats));
    } catch {
      // storage full or blocked
    }
  }, [chats, ready]);

  const active = chats.find((c) => c.id === activeId) || null;

  // Auto-scroll as messages stream in.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [active?.messages, loading]);

  // Auto-grow textarea.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 200) + "px";
  }, [input]);

  const updateChat = useCallback((id, updater) => {
    setChats((prev) => prev.map((c) => (c.id === id ? updater(c) : c)));
  }, []);

  function newChat() {
    if (loading) return;
    const empty = chats.find((c) => c.messages.length === 0);
    if (empty) {
      setActiveId(empty.id);
    } else {
      const c = makeChat(active?.model || defaultModel);
      setChats((prev) => [c, ...prev]);
      setActiveId(c.id);
    }
    setError("");
    setSidebarOpen(false);
  }

  function deleteChat(id) {
    if (loading) return;
    const remaining = chats.filter((c) => c.id !== id);
    if (remaining.length === 0) {
      const c = makeChat(defaultModel);
      setChats([c]);
      setActiveId(c.id);
    } else {
      setChats(remaining);
      if (id === activeId) setActiveId(remaining[0].id);
    }
  }

  function selectChat(id) {
    if (loading) return;
    setActiveId(id);
    setError("");
    setSidebarOpen(false);
  }

  function stop() {
    abortRef.current?.abort();
  }

  async function send(overrideText, baseMessages) {
    const text = (overrideText ?? input).trim();
    if (!text || loading || !active) return;

    const chatId = active.id;
    const model = active.model;
    const base = baseMessages ?? active.messages;
    const history = [...base, { role: "user", content: text }];

    setInput("");
    setError("");
    setLoading(true);

    updateChat(chatId, (c) => ({
      ...c,
      title: c.messages.length === 0 ? text.slice(0, 40) : c.title,
      messages: [...history, { role: "assistant", content: "" }],
      updatedAt: Date.now(),
    }));

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history, model }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        let msg = `Request failed (${res.status}).`;
        try {
          const data = await res.json();
          if (data?.error) msg = data.error;
        } catch {
          // ignore
        }
        throw new Error(msg);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        const snapshot = acc;
        updateChat(chatId, (c) => {
          const msgs = c.messages.slice();
          msgs[msgs.length - 1] = { role: "assistant", content: snapshot };
          return { ...c, messages: msgs };
        });
      }
    } catch (err) {
      if (err.name !== "AbortError") {
        setError(err.message || "Something went wrong.");
      }
    } finally {
      // Drop an empty assistant placeholder if nothing came back.
      updateChat(chatId, (c) => {
        const last = c.messages[c.messages.length - 1];
        if (last && last.role === "assistant" && !last.content) {
          return { ...c, messages: c.messages.slice(0, -1) };
        }
        return c;
      });
      setLoading(false);
      abortRef.current = null;
    }
  }

  function regenerate() {
    if (loading || !active) return;
    const msgs = active.messages;
    let i = msgs.length - 1;
    while (i >= 0 && msgs[i].role !== "user") i--;
    if (i < 0) return;
    send(msgs[i].content, msgs.slice(0, i));
  }

  function onKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  }

  const sorted = [...chats].sort((a, b) => b.updatedAt - a.updatedAt);
  const lastMsg = active?.messages[active.messages.length - 1];
  const canRegenerate = !loading && lastMsg && lastMsg.role === "assistant";

  const suggestions = [
    "Explain quantum computing in simple terms",
    "Write a Python function to reverse a linked list",
    "Give me a 3-day workout plan for beginners",
    "Help me write a polite email asking for an extension",
  ];

  return (
    <div className="app">
      <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
        <button className="new-chat" onClick={newChat} type="button">
          + New chat
        </button>
        <div className="chat-list">
          {sorted.map((c) => (
            <div
              key={c.id}
              className={`chat-item ${c.id === activeId ? "active" : ""}`}
              onClick={() => selectChat(c.id)}
            >
              <span className="chat-title">{c.title}</span>
              <button
                className="del"
                title="Delete chat"
                aria-label="Delete chat"
                onClick={(e) => {
                  e.stopPropagation();
                  deleteChat(c.id);
                }}
                type="button"
              >
                ×
              </button>
            </div>
          ))}
        </div>
        <div className="sidebar-footer">Powered by Groq</div>
      </aside>

      {sidebarOpen && <div className="backdrop" onClick={() => setSidebarOpen(false)} />}

      <main className="main">
        <header className="topbar">
          <button
            className="menu-btn"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open menu"
            type="button"
          >
            ☰
          </button>
          <select
            className="model-select"
            value={active?.model || defaultModel}
            disabled={loading || !active}
            onChange={(e) =>
              active && updateChat(active.id, (c) => ({ ...c, model: e.target.value }))
            }
          >
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </header>

        <div className="messages">
          {active && active.messages.length === 0 ? (
            <div className="empty">
              <h1>How can I help you today?</h1>
              <div className="suggestions">
                {suggestions.map((s) => (
                  <button key={s} onClick={() => send(s)} type="button">
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            active?.messages.map((m, i) => (
              <Message
                key={i}
                role={m.role}
                content={m.content}
                streaming={loading && i === active.messages.length - 1 && m.role === "assistant"}
              />
            ))
          )}
          {error && <div className="error">{error}</div>}
          <div ref={bottomRef} />
        </div>

        <div className="composer-wrap">
          {canRegenerate && (
            <button className="regen" onClick={regenerate} type="button">
              ↻ Regenerate response
            </button>
          )}
          <div className="composer">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Message Groq Chat…"
              rows={1}
              maxLength={8000}
            />
            {loading ? (
              <button className="send stop" onClick={stop} type="button" aria-label="Stop">
                ■
              </button>
            ) : (
              <button
                className="send"
                onClick={() => send()}
                disabled={!input.trim()}
                type="button"
                aria-label="Send"
              >
                ↑
              </button>
            )}
          </div>
          <p className="disclaimer">
            AI can make mistakes. Chats are stored only in this browser.
          </p>
        </div>
      </main>
    </div>
  );
}
