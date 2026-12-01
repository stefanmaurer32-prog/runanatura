
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "../../../lib/supabase/client";

type Location = "header" | "footer";

type MenuItem = {
  id: string;
  label: string;
  url: string;
  location: Location;
  sort_order: number;
  visible: boolean;
};

type Page = {
  id: string;
  title: string;
  slug: string;
};

export default function MenuAdmin() {
  const [supabase] = useState(() => createClient());

  const [items, setItems] = useState<MenuItem[]>([]);
  const [pages, setPages] = useState<Page[]>([]);
  const [location, setLocation] =
    useState<Location>("header");

  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [deleted, setDeleted] = useState<string[]>([]);

  const [versions, setVersions] = useState<
    Record<string, number>
  >({});

  async function loadData() {
    setLoading(true);

    try {
      const { data: auth } =
        await supabase.auth.getUser();

      if (!auth.user) {
        setAuthorized(false);
        return;
      }

      const { data: role, error: roleError } =
        await supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", auth.user.id)
          .single();

      if (
        roleError ||
        !role ||
        !["admin", "superadmin"].includes(role.role)
      ) {
        setAuthorized(false);
        return;
      }

      setAuthorized(true);

      const [menuResult, pageResult, versionResult] =
        await Promise.all([
          supabase
            .from("cms_navigation")
            .select("*")
            .order("sort_order")
            .order("id"),

          supabase
            .from("cms_published_pages")
            .select("page_id, slug, snapshot"),

          supabase
            .from("cms_published_navigation")
            .select("location, version_number"),
        ]);

      if (menuResult.error) throw menuResult.error;
      if (pageResult.error) throw pageResult.error;
      if (versionResult.error) throw versionResult.error;

      setItems(menuResult.data || []);

      setPages(
        (pageResult.data || []).map((p) => ({
          id: p.page_id,
          slug: p.slug,
          title: p.snapshot?.title || p.slug,
        }))
      );

      const nextVersions: Record<string, number> = {};

      for (const v of versionResult.data || []) {
        nextVersions[v.location] = v.version_number;
      }

      setVersions(nextVersions);
      setDirty(false);
      setDeleted([]);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Menüdaten konnten nicht geladen werden."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  useEffect(() => {
    function beforeUnload(e: BeforeUnloadEvent) {
      if (!dirty) return;
      e.preventDefault();
      e.returnValue = "";
    }

    window.addEventListener(
      "beforeunload",
      beforeUnload
    );

    return () =>
      window.removeEventListener(
        "beforeunload",
        beforeUnload
      );
  }, [dirty]);

  function validUrl(value: string) {
    const link = value.trim();

    if (
      !link ||
      /[\u0000-\u001f\u007f\\]/.test(link)
    ) {
      return false;
    }

    if (
      link.startsWith("/") &&
      !link.startsWith("//")
    ) {
      return true;
    }

    try {
      const parsed = new URL(link);

      return (
        ["http:", "https:"].includes(parsed.protocol) &&
        !parsed.username &&
        !parsed.password
      );
    } catch {
      return false;
    }
  }

  const currentItems = items
    .filter((item) => item.location === location)
    .sort((a, b) => a.sort_order - b.sort_order);

  function updateItem(
    id: string,
    changes: Partial<MenuItem>
  ) {
    setItems((old) =>
      old.map((item) =>
        item.id === id
          ? { ...item, ...changes }
          : item
      )
    );

    setDirty(true);
    setMessage("");
  }

  function addItem() {
    if (!label.trim() || !validUrl(url)) {
      setMessage(
        "Bitte einen Namen und einen gültigen Link eingeben."
      );
      return;
    }

    const maxOrder = Math.max(
      0,
      ...currentItems.map((item) => item.sort_order)
    );

    const item: MenuItem = {
      id: crypto.randomUUID(),
      label: label.trim(),
      url: url.trim(),
      location,
      sort_order: maxOrder + 1,
      visible: true,
    };

    setItems((old) => [...old, item]);
    setLabel("");
    setUrl("");
    setDirty(true);
    setMessage("Menüpunkt hinzugefügt.");
  }

  function moveItem(
    index: number,
    direction: number
  ) {
    const nextIndex = index + direction;

    if (
      nextIndex < 0 ||
      nextIndex >= currentItems.length
    ) {
      return;
    }

    const reordered = [...currentItems];

    [reordered[index], reordered[nextIndex]] = [
      reordered[nextIndex],
      reordered[index],
    ];

    const updated = reordered.map((item, i) => ({
      ...item,
      sort_order: i + 1,
    }));

    setItems((old) => [
      ...old.filter(
        (item) => item.location !== location
      ),
      ...updated,
    ]);

    setDirty(true);
    setMessage("");
  }

  function removeItem(id: string) {
    if (
      !window.confirm(
        "Diesen Menüpunkt wirklich entfernen?"
      )
    ) {
      return;
    }

    setItems((old) =>
      old.filter((item) => item.id !== id)
    );

    setDeleted((old) => [...old, id]);
    setDirty(true);
  }

  async function saveDraft() {
    if (
      items.some(
        (item) =>
          !item.label.trim() || !validUrl(item.url)
      )
    ) {
      throw new Error(
        "Bitte alle Menünamen und Links kontrollieren."
      );
    }

    if (items.length > 0) {
      const { error } = await supabase
        .from("cms_navigation")
        .upsert(
          items.map((item) => ({
            ...item,
            label: item.label.trim(),
            url: item.url.trim(),
          })),
          { onConflict: "id" }
        );

      if (error) throw error;
    }

    if (deleted.length > 0) {
      const { error } = await supabase
        .from("cms_navigation")
        .delete()
        .in("id", deleted);

      if (error) throw error;
    }

    setDeleted([]);
    setDirty(false);
  }

  async function handleSave() {
    setBusy(true);
    setMessage("");

    try {
      await saveDraft();

      setMessage(
        "Entwurf gespeichert. Das öffentliche Menü bleibt unverändert."
      );
    } catch (error: any) {
      setMessage(
        error.message || "Speichern fehlgeschlagen."
      );
    } finally {
      setBusy(false);
    }
  }

  async function publishMenu() {
    if (
      location === "header" &&
      !currentItems.some((item) => item.visible)
    ) {
      setMessage(
        "Das Hauptmenü benötigt mindestens einen sichtbaren Menüpunkt."
      );
      return;
    }

    if (
      !window.confirm(
        "Dieses Menü jetzt veröffentlichen?"
      )
    ) {
      return;
    }

    setBusy(true);
    setMessage("");

    try {
      await saveDraft();

      const { data, error } = await supabase.rpc(
        "cms_publish_navigation",
        { p_location: location }
      );

      if (error) throw error;

      setVersions((old) => ({
        ...old,
        [location]: Number(data),
      }));

      setMessage(
        "Menü erfolgreich veröffentlicht."
      );
    } catch (error: any) {
      setMessage(
        error.message ||
          "Veröffentlichung fehlgeschlagen."
      );
    } finally {
      setBusy(false);
    }
  }

  const panel = {
    background: "rgba(255,255,255,0.85)",
    border: "1px solid #B6C0A1",
    borderRadius: 18,
    padding: 22,
    marginBottom: 20,
  };

  const inputStyle = {
    width: "100%",
    padding: "12px",
    border: "1px solid #B6C0A1",
    borderRadius: 10,
    background: "#fff",
    color: "#293C20",
    fontFamily: "inherit",
    boxSizing: "border-box" as const,
  };

  const buttonStyle = {
    padding: "12px 18px",
    border: "none",
    borderRadius: 24,
    background: "#536B32",
    color: "#fff",
    fontFamily: "inherit",
    cursor: "pointer",
  };

  if (loading) {
    return <main>Menüverwaltung wird geladen …</main>;
  }

  if (!authorized) {
    return (
      <main>
        <h1>Kein Zugriff</h1>
        <Link href="/admin">Zur Administration</Link>
      </main>
    );
  }

  return (
    <main
      style={{
        maxWidth: 1100,
        margin: "30px auto",
        padding: "0 18px",
        color: "#293C20",
      }}
    >
      <Link
        href="/admin"
        onClick={(e) => {
          if (
            dirty &&
            !window.confirm(
              "Ungespeicherte Änderungen verwerfen?"
            )
          ) {
            e.preventDefault();
          }
        }}
      >
        ← Zur Administration
      </Link>

      <h1>Menüverwaltung</h1>

      <p>
        Verwalte das Hauptmenü und den Footer
        deiner Webseite.
      </p>

      <div
        style={{
          display: "flex",
          gap: 12,
          flexWrap: "wrap",
          margin: "24px 0",
        }}
      >
        <button
          style={{
            ...buttonStyle,
            background:
              location === "header"
                ? "#536B32"
                : "#B6C0A1",
          }}
          disabled={busy}
          onClick={() => setLocation("header")}
        >
          Hauptmenü
        </button>

        <button
          style={{
            ...buttonStyle,
            background:
              location === "footer"
                ? "#536B32"
                : "#B6C0A1",
          }}
          disabled={busy}
          onClick={() => setLocation("footer")}
        >
          Footer
        </button>
      </div>

      <div style={panel}>
        <h2>Neuen Menüpunkt erstellen</h2>

        <fieldset
          disabled={busy}
          style={{
            border: 0,
            padding: 0,
            display: "grid",
            gap: 12,
          }}
        >
          <label>Menüname</label>

          <input
            style={inputStyle}
            placeholder="z. B. Aktuelles"
            value={label}
            onChange={(e) =>
              setLabel(e.target.value)
            }
          />

          <label>Veröffentlichte Webseite auswählen</label>

          <select
            style={inputStyle}
            value={
              pages.some(
                (p) =>
                  (p.slug === "/"
                    ? "/"
                    : "/" + p.slug) === url
              )
                ? url
                : ""
            }
            onChange={(e) => {
              const selected = pages.find(
                (p) =>
                  (p.slug === "/"
                    ? "/"
                    : "/" + p.slug) === e.target.value
              );

              setUrl(e.target.value);

              if (selected && !label.trim()) {
                setLabel(selected.title);
              }
            }}
          >
            <option value="">
              Webseite auswählen …
            </option>

            {pages.map((page) => (
              <option
                key={page.id}
                value={
                  page.slug === "/"
                    ? "/"
                    : "/" + page.slug
                }
              >
                {page.title}
              </option>
            ))}
          </select>

          <label>Link oder externe URL</label>

          <input
            style={inputStyle}
            placeholder="/aktuelles oder https://..."
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />

          <button
            style={buttonStyle}
            onClick={addItem}
          >
            + Menüpunkt hinzufügen
          </button>
        </fieldset>
      </div>

      <div style={panel}>
        <h2>
          {location === "header"
            ? "Hauptmenü"
            : "Footer"}
        </h2>

        <p>
          Veröffentlichte Version:{" "}
          {versions[location] || "Noch keine"}
        </p>

        {dirty && (
          <p style={{ color: "#98603C" }}>
            Ungespeicherte Änderungen vorhanden.
          </p>
        )}

        {currentItems.length === 0 && (
          <p>Noch keine Menüpunkte vorhanden.</p>
        )}

        <fieldset
          disabled={busy}
          style={{ border: 0, padding: 0 }}
        >
          {currentItems.map((item, index) => (
            <div
              key={item.id}
              style={{
                border: "1px solid #B6C0A1",
                borderRadius: 14,
                padding: 16,
                marginBottom: 14,
                display: "grid",
                gap: 10,
                opacity: item.visible ? 1 : 0.65,
              }}
            >
              <strong>Menüpunkt {index + 1}</strong>

              <label>Name</label>

              <input
                style={inputStyle}
                value={item.label}
                onChange={(e) =>
                  updateItem(item.id, {
                    label: e.target.value,
                  })
                }
              />

              <label>Link</label>

              <input
                style={inputStyle}
                value={item.url}
                onChange={(e) =>
                  updateItem(item.id, {
                    url: e.target.value,
                  })
                }
              />

              <label>
                <input
                  type="checkbox"
                  checked={item.visible}
                  onChange={(e) =>
                    updateItem(item.id, {
                      visible: e.target.checked,
                    })
                  }
                />{" "}
                Sichtbar
              </label>

              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 10,
                }}
              >
                <button
                  style={buttonStyle}
                  disabled={index === 0}
                  onClick={() =>
                    moveItem(index, -1)
                  }
                >
                  ↑ Nach oben
                </button>

                <button
                  style={buttonStyle}
                  disabled={
                    index === currentItems.length - 1
                  }
                  onClick={() =>
                    moveItem(index, 1)
                  }
                >
                  ↓ Nach unten
                </button>

                <button
                  style={{
                    ...buttonStyle,
                    background: "#98603C",
                  }}
                  onClick={() =>
                    removeItem(item.id)
                  }
                >
                  Entfernen
                </button>
              </div>
            </div>
          ))}
        </fieldset>
      </div>

      <div style={panel}>
        <h2>Menüvorschau</h2>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "center",
            gap: 22,
            padding: "25px 10px",
          }}
        >
          {currentItems
            .filter((item) => item.visible)
            .map((item) => (
              <span key={item.id}>
                {item.label}
              </span>
            ))}
        </div>
      </div>

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 14,
          marginBottom: 20,
        }}
      >
        <button
          style={buttonStyle}
          disabled={busy}
          onClick={handleSave}
        >
          Entwurf speichern
        </button>

        <button
          style={{
            ...buttonStyle,
            background: "#293C20",
          }}
          disabled={busy}
          onClick={publishMenu}
        >
          {busy
            ? "Bitte warten …"
            : "Menü veröffentlichen"}
        </button>
      </div>

      {message && (
        <div
          role="status"
          style={{
            ...panel,
            background: "#F6F4E7",
          }}
        >
          {message}
        </div>
      )}
    </main>
  );
}
