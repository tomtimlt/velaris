import { useState, type FormEvent, type ReactNode } from "react";
import { Check, Pencil, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { navSections } from "@/lib/nav";
import { useProMode } from "@/lib/proMode";
import { setActivePreset, usePresets, type Preset } from "@/lib/presets";
import { cn } from "@/lib/utils";
import Panel from "@/components/macro/Panel";
import GridCell from "@/components/macro/primitives/GridCell";
import EmptyState from "@/components/macro/primitives/EmptyState";
import Tag from "@/components/macro/primitives/Tag";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-section-label uppercase text-text-secondary">
        {label}
      </span>
      {children}
    </label>
  );
}

const inputClass =
  "h-9 w-full rounded-md border border-border bg-bg-input px-3 text-body text-text-primary outline-none transition-colors focus:border-border-strong";

function PresetEditor({
  preset,
  isActive,
}: {
  preset: Preset;
  isActive: boolean;
}) {
  const utils = trpc.useUtils();
  const [proMode] = useProMode();
  const [name, setName] = useState(preset.name);
  const [editing, setEditing] = useState(false);

  const refresh = () => void utils.presets.list.invalidate();

  const rename = trpc.presets.rename.useMutation({
    onSuccess: () => {
      setEditing(false);
      refresh();
    },
  });
  const setHidden = trpc.presets.setHidden.useMutation({ onSuccess: refresh });

  const submitRename = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim() && name !== preset.name)
      rename.mutate({ id: preset.id, name: name.trim() });
  };

  const toggle = (path: string) => {
    const hidden = new Set(preset.hiddenPaths);
    if (hidden.has(path)) hidden.delete(path);
    else hidden.add(path);
    setHidden.mutate({ id: preset.id, hiddenPaths: [...hidden] });
  };

  return (
    <div className="flex flex-col gap-4">
      {editing ? (
        <form onSubmit={submitRename} className="flex items-end gap-2">
          <Field label="Preset name">
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              className={cn(inputClass, "w-52")}
            />
          </Field>
          <button
            type="submit"
            disabled={rename.isPending || !name.trim()}
            className="flex h-9 items-center rounded-md bg-accent-solid px-3 text-label-sm font-semibold text-white transition-colors duration-100 hover:bg-accent-solid-hover disabled:opacity-50"
          >
            {rename.isPending ? "Saving" : "Save"}
          </button>
          <button
            type="button"
            onClick={() => {
              setEditing(false);
              setName(preset.name);
            }}
            className="flex h-9 items-center rounded-md bg-bg-input px-3 text-label-sm text-text-secondary transition-colors duration-100 hover:text-text-primary"
          >
            Cancel
          </button>
        </form>
      ) : (
        <div className="flex items-center gap-2">
          <span className="text-value-md text-text-primary">{preset.name}</span>
          {isActive && (
            <Tag tone="accent" className="shrink-0">
              Applied
            </Tag>
          )}
          <button
            type="button"
            onClick={() => setEditing(true)}
            title="Rename preset"
            className="flex h-7 w-7 items-center justify-center rounded-md text-text-muted transition-colors duration-100 hover:bg-bg-input hover:text-text-primary"
          >
            <Pencil size={13} strokeWidth={2} />
          </button>
        </div>
      )}

      {isActive && (
        <p className="text-label-sm text-text-muted">
          This preset is applied — checking or unchecking an item changes the
          live nav immediately.
        </p>
      )}

      <div>
        <div className="mb-2 text-section-label uppercase text-text-secondary">
          Visible nav items
        </div>
        <div className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
          {navSections(proMode).map(section => (
            <div key={section.title}>
              <div className="mb-1 text-mono-sm uppercase tracking-[0.1em] text-text-disabled">
                {section.title}
              </div>
              <div className="flex flex-col gap-0.5">
                {section.items.map(item => {
                  const checked = !preset.hiddenPaths.includes(item.path);
                  return (
                    <label
                      key={item.path}
                      className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1 hover:bg-bg-input"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggle(item.path)}
                        className="h-3.5 w-3.5 shrink-0 accent-accent"
                      />
                      <item.icon
                        size={13}
                        strokeWidth={2}
                        className="shrink-0 text-text-muted"
                      />
                      <span className="truncate text-body text-text-secondary">
                        {item.label}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Create, rename, apply and delete saved view presets. */
export default function Presets() {
  const { query, presets, active } = usePresets();
  const utils = trpc.useUtils();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState("");

  const selected =
    presets.find(p => p.id === selectedId) ??
    presets.find(p => p.id === active?.id) ??
    presets[0] ??
    null;

  const refresh = () => void utils.presets.list.invalidate();

  const create = trpc.presets.create.useMutation({
    onSuccess: created => {
      setName("");
      setSelectedId(created.id);
      refresh();
    },
  });

  const remove = trpc.presets.remove.useMutation({
    onSuccess: () => {
      setSelectedId(null);
      refresh();
    },
  });

  const submitCreate = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) create.mutate({ name: name.trim(), hiddenPaths: [] });
  };

  return (
    <div className="grid grid-cols-12 gap-3">
      <GridCell index={0} span="col-span-12 lg:col-span-4" minH="min-h-[420px]">
        <Panel title="Presets" className="flex-1" bodyClassName="p-0">
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            {presets.length === 0 ? (
              <EmptyState message="No presets yet" />
            ) : (
              presets.map(p => (
                <div
                  key={p.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedId(p.id)}
                  onKeyDown={e => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedId(p.id);
                    }
                  }}
                  className={cn(
                    "flex cursor-pointer items-center gap-2 border-b border-border px-4 py-2.5 text-left transition-colors duration-100",
                    p.id === selected?.id
                      ? "bg-bg-input"
                      : "hover:bg-bg-input/60"
                  )}
                >
                  <SlidersHorizontal
                    size={14}
                    strokeWidth={2}
                    className="shrink-0 text-text-muted"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body-strong text-text-primary">
                      {p.name}
                    </span>
                    <span className="block truncate text-mono-sm text-text-disabled">
                      {p.hiddenPaths.length === 0
                        ? "All items visible"
                        : `${p.hiddenPaths.length} item${p.hiddenPaths.length > 1 ? "s" : ""} hidden`}
                    </span>
                  </span>
                  {p.id === active?.id && (
                    <Tag tone="accent" className="shrink-0">
                      Applied
                    </Tag>
                  )}
                  <button
                    type="button"
                    aria-label={`Apply ${p.name}`}
                    title={`Apply ${p.name}`}
                    disabled={p.id === active?.id || remove.isPending}
                    onClick={e => {
                      e.stopPropagation();
                      setActivePreset(p.id);
                    }}
                    className="flex h-6 w-6 shrink-0 items-center justify-center text-text-secondary transition-colors duration-100 hover:text-accent disabled:cursor-not-allowed disabled:text-text-disabled"
                  >
                    <Check size={14} strokeWidth={2.5} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${p.name}`}
                    title={
                      presets.length <= 1
                        ? "At least one preset must remain"
                        : `Delete ${p.name}`
                    }
                    disabled={presets.length <= 1 || remove.isPending}
                    onClick={e => {
                      e.stopPropagation();
                      remove.mutate({ id: p.id });
                    }}
                    className="flex h-6 w-6 shrink-0 items-center justify-center text-text-secondary transition-colors duration-100 hover:text-down disabled:cursor-not-allowed disabled:text-text-disabled disabled:hover:text-text-disabled"
                  >
                    <Trash2 size={13} strokeWidth={1.5} />
                  </button>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={submitCreate}
            className="flex flex-col gap-2 border-t border-border p-3"
          >
            <div className="text-section-label uppercase text-text-secondary">
              New preset
            </div>
            <Field label="Name">
              <input
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="News desk"
                className={inputClass}
              />
            </Field>
            {create.isError && (
              <p className="text-mono-sm text-down">{create.error.message}</p>
            )}
            <button
              type="submit"
              disabled={!name.trim() || create.isPending}
              className="flex h-9 items-center justify-center gap-2 rounded-md bg-accent-solid text-label-sm font-semibold text-white transition-colors duration-150 hover:bg-accent-solid-hover disabled:cursor-not-allowed disabled:bg-bg-input disabled:text-text-muted"
            >
              <Plus size={13} strokeWidth={2} />
              {create.isPending ? "Creating" : "Create preset"}
            </button>
          </form>
        </Panel>
      </GridCell>

      <GridCell index={1} span="col-span-12 lg:col-span-8" minH="min-h-[420px]">
        <Panel
          title={selected ? `Sidebar — ${selected.name}` : "Sidebar"}
          className="flex-1"
          loading={query.isLoading}
        >
          {selected ? (
            <PresetEditor
              key={selected.id}
              preset={selected}
              isActive={selected.id === active?.id}
            />
          ) : (
            <EmptyState message="Select a preset" />
          )}
        </Panel>
      </GridCell>
    </div>
  );
}
