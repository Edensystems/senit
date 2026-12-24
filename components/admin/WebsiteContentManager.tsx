"use client";

import { ChangeEvent, FormEvent, useEffect, useState } from "react";
import type { WebsiteContentType } from "@/lib/website-content";

type FormState = {
  title: string;
  description: string;
  iconUrl: string;
  verificationUrl: string;
  sealType: string;
  isVerified: boolean;
  isActive: boolean;
  displayOrder: number;
  name: string;
  logoUrl: string;
  websiteUrl: string;
  isAuthorized: boolean;
  userName: string;
  testimonial: string;
  rating: number;
  avatarUrl: string;
  socialHandle: string;
  socialPlatform: string;
  profileUrl: string;
  location: string;
  submittedAt: string;
  isFeatured: boolean;
  consentConfirmed: boolean;
  isPublished: boolean;
};

type ContentRecord = Partial<FormState> & {
  id: string;
  createdAt?: string;
};

type ImageField = "iconUrl" | "logoUrl" | "avatarUrl";

const pageDetails: Record<WebsiteContentType, { title: string; description: string; singular: string }> = {
  "trust-seals": {
    title: "Trust Seals",
    description: "Manage approved security indicators and provider or certification references. Never publish unverified claims.",
    singular: "trust seal",
  },
  testimonials: {
    title: "Testimonials",
    description: "Publish only authentic testimonials after confirming customer and media consent.",
    singular: "testimonial",
  },
  partners: {
    title: "Partners",
    description: "Only publish organizations that have authorized their partner listing.",
    singular: "partner",
  },
  "payment-methods": {
    title: "Payment Methods",
    description: "Manage footer display only. Checkout availability remains controlled by country and provider settings.",
    singular: "payment method",
  },
};

function emptyForm(): FormState {
  return {
    title: "",
    description: "",
    iconUrl: "",
    verificationUrl: "",
    sealType: "OTHER",
    isVerified: false,
    isActive: false,
    displayOrder: 0,
    name: "",
    logoUrl: "",
    websiteUrl: "",
    isAuthorized: false,
    userName: "",
    testimonial: "",
    rating: 5,
    avatarUrl: "",
    socialHandle: "",
    socialPlatform: "",
    profileUrl: "",
    location: "",
    submittedAt: "",
    isFeatured: false,
    consentConfirmed: false,
    isPublished: false,
  };
}

function toLocalDateTime(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function recordToForm(record: ContentRecord): FormState {
  return {
    ...emptyForm(),
    ...record,
    title: record.title || "",
    description: record.description || "",
    iconUrl: record.iconUrl || "",
    verificationUrl: record.verificationUrl || "",
    sealType: record.sealType || "OTHER",
    name: record.name || "",
    logoUrl: record.logoUrl || "",
    websiteUrl: record.websiteUrl || "",
    userName: record.userName || "",
    testimonial: record.testimonial || "",
    avatarUrl: record.avatarUrl || "",
    socialHandle: record.socialHandle || "",
    socialPlatform: record.socialPlatform || "",
    profileUrl: record.profileUrl || "",
    location: record.location || "",
    submittedAt: toLocalDateTime(record.submittedAt as string | null | undefined),
    rating: record.rating || 5,
    displayOrder: record.displayOrder || 0,
  };
}

export default function WebsiteContentManager({ type }: { type: WebsiteContentType }) {
  const details = pageDetails[type];
  const [items, setItems] = useState<ContentRecord[]>([]);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [editing, setEditing] = useState<ContentRecord | null>(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<ImageField | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);

  async function loadItems() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/website-content/${type}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `Failed to load ${details.title.toLowerCase()}`);
      setItems(result.items);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load website content");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadItems();
  }, [type]);

  function updateField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({
      ...current,
      [key]: value,
      ...(key === "consentConfirmed" && value === false ? { isPublished: false } : {}),
    }));
    if (key === "iconUrl" || key === "logoUrl" || key === "avatarUrl") setPreviewFailed(false);
  }

  function startCreate() {
    setEditing(null);
    setForm(emptyForm());
    setPreviewFailed(false);
    setShowForm(true);
    setError(null);
    setMessage(null);
  }

  function startEdit(item: ContentRecord) {
    setEditing(item);
    setForm(recordToForm(item));
    setPreviewFailed(false);
    setShowForm(true);
    setError(null);
    setMessage(null);
  }

  function cancelEdit() {
    setEditing(null);
    setForm(emptyForm());
    setShowForm(false);
    setPreviewFailed(false);
  }

  async function uploadImage(field: ImageField, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError("Image must be 2 MB or smaller.");
      return;
    }

    const body = new FormData();
    body.append("file", file);
    setUploading(field);
    setError(null);
    try {
      const response = await fetch("/api/admin/website-assets", { method: "POST", body });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Image upload failed");
      updateField(field, result.url);
      setMessage("Image uploaded.");
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Image upload failed");
    } finally {
      setUploading(null);
    }
  }

  function buildPayload(): Record<string, string | number | boolean | null> {
    if (type === "trust-seals") {
      return {
        title: form.title,
        description: form.description,
        iconUrl: form.iconUrl || null,
        verificationUrl: form.verificationUrl || null,
        sealType: form.sealType,
        isVerified: form.isVerified,
        isActive: form.isActive,
        displayOrder: form.displayOrder,
      };
    }
    if (type === "testimonials") {
      return {
        userName: form.userName,
        testimonial: form.testimonial,
        rating: form.rating,
        avatarUrl: form.avatarUrl || null,
        socialHandle: form.socialHandle || null,
        socialPlatform: form.socialPlatform || null,
        profileUrl: form.profileUrl || null,
        location: form.location || null,
        submittedAt: form.submittedAt ? new Date(form.submittedAt).toISOString() : null,
        isFeatured: form.isFeatured,
        consentConfirmed: form.consentConfirmed,
        isPublished: form.isPublished,
        displayOrder: form.displayOrder,
      };
    }
    if (type === "partners") {
      return {
        name: form.name,
        description: form.description,
        logoUrl: form.logoUrl || null,
        websiteUrl: form.websiteUrl || null,
        isAuthorized: form.isAuthorized,
        isActive: form.isActive,
        displayOrder: form.displayOrder,
      };
    }
    return {
      name: form.name,
      iconUrl: form.iconUrl || null,
      isAuthorized: form.isAuthorized,
      isActive: form.isActive,
      displayOrder: form.displayOrder,
    };
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(
        editing ? `/api/admin/website-content/${type}/${editing.id}` : `/api/admin/website-content/${type}`,
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(buildPayload()),
        }
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Failed to save website content");
      setMessage(`${details.singular[0].toUpperCase()}${details.singular.slice(1)} ${editing ? "updated" : "created"}.`);
      setShowForm(false);
      setEditing(null);
      setForm(emptyForm());
      await loadItems();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Failed to save website content");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(item: ContentRecord) {
    const field = type === "testimonials" ? "isPublished" : "isActive";
    const currentlyActive = type === "testimonials" ? item.isPublished : item.isActive;
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/website-content/${type}/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [field]: !currentlyActive }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `Failed to update ${details.singular}`);
      setMessage(`${details.singular[0].toUpperCase()}${details.singular.slice(1)} ${currentlyActive ? "disabled" : "enabled"}.`);
      await loadItems();
    } catch (toggleError) {
      setError(toggleError instanceof Error ? toggleError.message : "Failed to update website content");
    }
  }

  async function deleteItem(item: ContentRecord) {
    const label = item.name || item.title || item.userName || details.singular;
    if (!window.confirm(`Delete "${label}"? This cannot be undone.`)) return;
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/website-content/${type}/${item.id}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Delete failed");
      setMessage(`${details.singular[0].toUpperCase()}${details.singular.slice(1)} deleted.`);
      await loadItems();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Delete failed");
    }
  }

  const visibleItems = items.filter((item) => {
    const text = [item.name, item.title, item.userName, item.testimonial, item.description].filter(Boolean).join(" ").toLowerCase();
    return text.includes(search.trim().toLowerCase());
  });
  function renderImageInput(field: ImageField, label: string) {
    const value = form[field];
    return (
      <div className="grid gap-2">
        <label className="text-sm font-semibold">
          {label} URL
          <input value={value} onChange={(event) => updateField(field, event.target.value)} placeholder="https://… or upload below" className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" />
        </label>
        <label className="text-xs text-sd-muted">
          Upload JPEG, PNG, or WebP (2 MB max)
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => void uploadImage(field, event)} disabled={uploading !== null} className="mt-1 block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-white/10 file:px-3 file:py-2 file:text-white" />
        </label>
        {uploading === field && <span className="text-xs text-sd-muted">Uploading…</span>}
        {value && !previewFailed && (
          <img src={value} alt={`${label} preview`} onError={() => setPreviewFailed(true)} className="h-16 w-24 rounded-lg border border-sd-border bg-sd-bg p-2 object-contain" />
        )}
        {value && previewFailed && <span className="text-xs text-amber-300">Preview unavailable. Check the image URL.</span>}
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-black">{details.title}</h1>
          <p className="mt-1 max-w-3xl text-sm text-sd-muted">{details.description}</p>
        </div>
        <button type="button" onClick={startCreate} className="rounded-full bg-sd-green px-5 py-2.5 text-sm font-bold text-sd-bg hover:bg-sd-greenHover">
          Add New
        </button>
      </div>

      {error && <div role="alert" className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</div>}
      {message && <div role="status" className="mt-4 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">{message}</div>}

      {showForm && (
        <form onSubmit={save} className="mt-5 grid gap-4 rounded-2xl border border-sd-border bg-sd-card p-5">
          <h2 className="font-bold">{editing ? "Edit" : "Create"} {details.singular}</h2>

          {type === "trust-seals" && (
            <>
              <label className="text-sm font-semibold">Title<input required minLength={2} maxLength={120} value={form.title} onChange={(event) => updateField("title", event.target.value)} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" /></label>
              <label className="text-sm font-semibold">Short description<textarea maxLength={500} rows={2} value={form.description} onChange={(event) => updateField("description", event.target.value)} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" /></label>
              {renderImageInput("iconUrl", "Icon")}
              <label className="text-sm font-semibold">Verification or destination URL<input type="url" value={form.verificationUrl} onChange={(event) => updateField("verificationUrl", event.target.value)} placeholder="https://…" className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" /></label>
              <label className="text-sm font-semibold">Seal type<select value={form.sealType} onChange={(event) => updateField("sealType", event.target.value)} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm"><option value="SECURITY_INDICATOR">Security indicator</option><option value="PAYMENT_PROVIDER">Payment provider</option><option value="VERIFIED_CERTIFICATION">Verified certification</option><option value="OTHER">Other approved trust signal</option></select></label>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" checked={form.isVerified} onChange={(event) => updateField("isVerified", event.target.checked)} />
                <span>
                  {form.sealType === "VERIFIED_CERTIFICATION"
                    ? "I reviewed evidence for this certification and approve this claim for publication."
                    : form.sealType === "PAYMENT_PROVIDER"
                      ? "I confirmed this provider is integrated and its brand use is approved."
                      : "I reviewed this claim and approve it as accurate for publication."}
                </span>
              </label>
              {renderActiveControl()}
            </>
          )}

          {type === "testimonials" && (
            <>
              <label className="text-sm font-semibold">Customer display name<input required minLength={2} maxLength={100} value={form.userName} onChange={(event) => updateField("userName", event.target.value)} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" /></label>
              <label className="text-sm font-semibold">Full testimonial<textarea required minLength={10} maxLength={3000} rows={5} value={form.testimonial} onChange={(event) => updateField("testimonial", event.target.value)} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" /></label>
              <div className="grid gap-3 sm:grid-cols-2">
                {renderImageInput("avatarUrl", "Customer photo or avatar")}
                <label className="text-sm font-semibold">Location<input maxLength={120} value={form.location} onChange={(event) => updateField("location", event.target.value)} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" /></label>
                <label className="text-sm font-semibold">Social media handle<input maxLength={100} value={form.socialHandle} onChange={(event) => updateField("socialHandle", event.target.value)} placeholder="@handle" className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" /></label>
                <label className="text-sm font-semibold">Social platform<select value={form.socialPlatform} onChange={(event) => updateField("socialPlatform", event.target.value)} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm"><option value="">Not provided</option><option value="FACEBOOK">Facebook</option><option value="INSTAGRAM">Instagram</option><option value="TIKTOK">TikTok</option><option value="X">X</option><option value="YOUTUBE">YouTube</option><option value="OTHER">Other</option></select></label>
                <label className="text-sm font-semibold">Social profile URL<input type="url" value={form.profileUrl} onChange={(event) => updateField("profileUrl", event.target.value)} placeholder="https://…" className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" /></label>
                <label className="text-sm font-semibold">Date submitted<input type="date" value={form.submittedAt.slice(0, 10)} onChange={(event) => updateField("submittedAt", event.target.value ? `${event.target.value}T12:00` : "")} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" /></label>
                <label className="text-sm font-semibold">Rating<input type="number" min={1} max={5} value={form.rating} onChange={(event) => updateField("rating", Number(event.target.value))} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" /></label>
              </div>
              <label className="flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-sm">
                <input type="checkbox" checked={form.consentConfirmed} onChange={(event) => updateField("consentConfirmed", event.target.checked)} />
                <span>I confirm this is a genuine customer testimonial and the customer authorized publication, including their photo and social handle where provided.</span>
              </label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isFeatured} onChange={(event) => updateField("isFeatured", event.target.checked)} /> Featured testimonial</label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isPublished} disabled={!form.consentConfirmed} onChange={(event) => updateField("isPublished", event.target.checked)} /> Published (requires consent confirmation)</label>
              {renderOrderControl()}
            </>
          )}

          {type === "partners" && (
            <>
              <label className="text-sm font-semibold">Partner name<input required minLength={2} maxLength={120} value={form.name} onChange={(event) => updateField("name", event.target.value)} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" /></label>
              <label className="text-sm font-semibold">Short description<textarea maxLength={500} rows={2} value={form.description} onChange={(event) => updateField("description", event.target.value)} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" /></label>
              {renderImageInput("logoUrl", "Partner logo")}
              <label className="text-sm font-semibold">Website URL<input type="url" value={form.websiteUrl} onChange={(event) => updateField("websiteUrl", event.target.value)} placeholder="https://…" className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" /></label>
              <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={form.isAuthorized} onChange={(event) => updateField("isAuthorized", event.target.checked)} /><span>I confirm this organization authorized its partner listing.</span></label>
              {renderActiveControl()}
            </>
          )}

          {type === "payment-methods" && (
            <>
              <label className="text-sm font-semibold">Payment method name<input required minLength={2} maxLength={80} value={form.name} onChange={(event) => updateField("name", event.target.value)} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" /></label>
              {renderImageInput("iconUrl", "Official or approved payment icon")}
              <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={form.isAuthorized} onChange={(event) => updateField("isAuthorized", event.target.checked)} /><span>I confirm this payment brand asset is official or approved for display.</span></label>
              <p className="text-xs text-sd-muted">This controls the footer display only. It does not enable a payment channel at checkout.</p>
              {renderActiveControl()}
            </>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            {type !== "testimonials" && (
              <label className="text-sm font-semibold">Display order<input type="number" min={0} max={100000} value={form.displayOrder} onChange={(event) => updateField("displayOrder", Number(event.target.value))} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" /></label>
            )}
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={cancelEdit} className="rounded-full border border-sd-border px-5 py-2 text-sm hover:bg-white/5">Cancel</button>
            <button type="submit" disabled={saving || uploading !== null} className="rounded-full bg-sd-green px-6 py-2 text-sm font-bold text-sd-bg disabled:opacity-60">{saving ? "Saving…" : editing ? "Save changes" : "Create"}</button>
          </div>
        </form>
      )}

      <div className="mt-5">
        <label className="block max-w-sm text-sm font-semibold">
          Search {details.title.toLowerCase()}
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by name or text" className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" />
        </label>
      </div>

      {loading ? (
        <div className="mt-5 text-sm text-sd-muted">Loading {details.title.toLowerCase()}…</div>
      ) : visibleItems.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-sd-border bg-sd-card p-6 text-sm text-sd-muted">{items.length ? "No items match this search." : `No ${details.title.toLowerCase()} yet.`}</div>
      ) : (
        <div className="mt-5 grid gap-3">
          {visibleItems.map((item) => {
            const label = item.name || item.title || item.userName || details.singular;
            const isEnabled = type === "testimonials" ? item.isPublished : item.isActive;
            return (
              <article key={item.id} className="rounded-2xl border border-sd-border bg-sd-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-bold">{label}</h2>
                      <span className={`rounded-full px-2 py-0.5 text-xs ${isEnabled ? "bg-emerald-500/15 text-emerald-300" : "bg-white/10 text-sd-muted"}`}>{isEnabled ? (type === "testimonials" ? "Published" : "Active") : (type === "testimonials" ? "Draft" : "Inactive")}</span>
                      {type === "testimonials" && item.isFeatured && <span className="rounded-full bg-sd-green/15 px-2 py-0.5 text-xs text-sd-green">Featured</span>}
                      {type === "testimonials" && !item.consentConfirmed && <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-300">Consent not confirmed</span>}
                      {type === "trust-seals" && !item.isVerified && <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-300">Approval pending</span>}
                      {type === "partners" && !item.isAuthorized && <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-300">Authorization pending</span>}
                      {type === "payment-methods" && !item.isAuthorized && <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-300">Authorization pending</span>}
                    </div>
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm text-sd-muted">{item.testimonial || item.description || item.verificationUrl || item.websiteUrl || item.socialHandle || (type === "payment-methods" ? item.iconUrl : "") || "—"}</p>
                    <div className="mt-2 text-xs text-sd-muted">Display order: {item.displayOrder ?? 0}</div>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <button type="button" onClick={() => startEdit(item)} className="rounded-full bg-white px-3 py-1.5 text-xs font-bold text-sd-bg">Edit</button>
                    <button type="button" onClick={() => void toggleActive(item)} className="rounded-full border border-sd-border px-3 py-1.5 text-xs hover:bg-white/5">{isEnabled ? "Disable" : "Enable"}</button>
                    <button type="button" onClick={() => void deleteItem(item)} className="rounded-full border border-red-500/30 px-3 py-1.5 text-xs text-red-300 hover:bg-red-500/10">Delete</button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );

  function renderActiveControl() {
    const checked = type === "testimonials" ? form.isPublished : form.isActive;
    const key = type === "testimonials" ? "isPublished" : "isActive";
    const disabled = (type === "testimonials" && !form.consentConfirmed) ||
      (type === "trust-seals" && !form.isVerified) ||
      (type === "partners" && !form.isAuthorized) ||
      (type === "payment-methods" && (!form.iconUrl || !form.isAuthorized));
    return (
      <>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => updateField(key, event.target.checked)} />
          {type === "testimonials" ? "Published" : "Active"}
        </label>
      </>
    );
  }

  function renderOrderControl() {
    return (
      <label className="text-sm font-semibold">Display order<input type="number" min={0} max={100000} value={form.displayOrder} onChange={(event) => updateField("displayOrder", Number(event.target.value))} className="mt-1 w-full rounded-xl bg-sd-bg border border-sd-border px-3 py-2 text-sm" /></label>
    );
  }
}
