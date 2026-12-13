import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button, Dialog, toast } from "@/design/components/ui";
import { ApiError, api } from "@/lib/api";
import type { Category } from "./types";

export interface CategoryDialogProps {
  open: boolean;
  categories?: Category[];
  onClose: () => void;
  onCreated?: (category: Category) => void;
}

export function CategoryDialog({
  open,
  categories: categoriesProp,
  onClose,
  onCreated,
}: CategoryDialogProps) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");

  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    enabled: open && categoriesProp === undefined,
    queryFn: ({ signal }) => api.get<{ data: Category[] }>("/categories", undefined, signal),
  });

  const categories = categoriesProp ?? categoriesQuery.data?.data ?? [];

  const createMutation = useMutation({
    mutationFn: (categoryName: string) =>
      api.post<Category>("/categories", {
        name: categoryName,
        position: categories.length,
      }),
    onSuccess: async (created) => {
      setName("");
      await queryClient.invalidateQueries({ queryKey: ["categories"] });
      toast.success(`Categoría "${created.name}" creada`);
      onCreated?.(created);
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        toast.error(err.problem.detail ?? err.problem.title);
      } else {
        toast.error("No se pudo crear la categoría");
      }
    },
  });

  const renameMutation = useMutation({
    mutationFn: ({ id, nextName }: { id: string; nextName: string }) =>
      api.patch<Category>(`/categories/${id}`, { name: nextName }),
    onSuccess: async (updated) => {
      setEditingId(null);
      setEditingName("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["categories"] }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
      ]);
      toast.success(`Categoría "${updated.name}" renombrada`);
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        toast.error(err.problem.detail ?? err.problem.title);
      } else {
        toast.error("No se pudo renombrar la categoría");
      }
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.del<void>(`/categories/${id}`),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["categories"] }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
      ]);
      toast.success("Categoría eliminada");
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        toast.error(err.problem.detail ?? err.problem.title);
      } else {
        toast.error("No se pudo eliminar la categoría");
      }
    },
  });

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || createMutation.isPending) return;
    createMutation.mutate(trimmed);
  }

  function startEditing(category: Category) {
    setEditingId(category.id);
    setEditingName(category.name);
  }

  function saveEditing() {
    if (!editingId || renameMutation.isPending) return;
    const trimmed = editingName.trim();
    if (!trimmed) {
      toast.error("Escribe un nombre para la categoría.");
      return;
    }
    renameMutation.mutate({ id: editingId, nextName: trimmed });
  }

  const busy = createMutation.isPending || renameMutation.isPending || deleteMutation.isPending;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Categorías del catálogo"
      description="Organiza el menú o la colección que verán tus clientes y tu equipo."
      footer={
        <Button variant="secondary" onClick={onClose}>
          Listo
        </Button>
      }
    >
      <form onSubmit={handleCreate} className="space-y-2">
        <label htmlFor="new-category-name" className="text-sm text-muted">
          Nueva categoría
        </label>
        <div className="flex gap-2">
          <input
            id="new-category-name"
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ej. Bebidas de temporada"
            className="min-h-11 min-w-0 flex-1 rounded-md border border-line bg-surface px-3 text-sm text-fg placeholder:text-muted/60 focus:border-accent"
          />
          <Button type="submit" disabled={!name.trim() || busy} loading={createMutation.isPending}>
            <Plus className="size-4" aria-hidden />
            Crear
          </Button>
        </div>
      </form>

      <div className="mt-5 space-y-2">
        {categories.length === 0 ? (
          <p className="rounded-md border border-dashed border-line px-3 py-4 text-center text-xs text-muted">
            Aún no hay categorías registradas.
          </p>
        ) : (
          categories.map((category) => {
            const editing = editingId === category.id;
            return (
              <div
                key={category.id}
                className="rounded-md border border-line bg-surface-2 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  {editing ? (
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <input
                        type="text"
                        value={editingName}
                        onChange={(event) => setEditingName(event.target.value)}
                        aria-label={`Nuevo nombre para ${category.name}`}
                        className="min-h-11 min-w-0 flex-1 rounded border border-line bg-surface px-2.5 text-sm text-fg focus:border-accent"
                        autoFocus
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Guardar nombre"
                        disabled={busy}
                        onClick={saveEditing}
                        className="size-11 min-h-11"
                      >
                        <Check className="size-4 text-accent" aria-hidden />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Cancelar edición"
                        onClick={() => setEditingId(null)}
                        className="size-11 min-h-11"
                      >
                        <X className="size-4 text-muted" aria-hidden />
                      </Button>
                    </div>
                  ) : (
                    <>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-fg">{category.name}</p>
                        <p className="text-[11px] text-muted">
                          Posición <span className="num">{category.position}</span>
                          {category.description ? ` · ${category.description}` : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Renombrar ${category.name}`}
                          disabled={busy}
                          onClick={() => startEditing(category)}
                          className="size-11 min-h-11"
                        >
                          <Pencil className="size-3.5 text-muted" aria-hidden />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Eliminar ${category.name}`}
                          disabled={busy}
                          onClick={() => deleteMutation.mutate(category.id)}
                          className="size-11 min-h-11"
                        >
                          <Trash2 className="size-3.5 text-muted" aria-hidden />
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </Dialog>
  );
}
