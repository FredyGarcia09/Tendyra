import { useState, type FormEvent } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button, Dialog, toast } from "@/design/components/ui";
import { createCategory, deleteCategory, renameCategory } from "@/data/store";
import type { Category, Product } from "@/data/types";

export interface CategoryDialogProps {
  open: boolean;
  businessSlug: string;
  categories: Category[];
  products: Product[];
  onClose: () => void;
}

export function CategoryDialog({
  open,
  businessSlug,
  categories,
  products,
  onClose,
}: CategoryDialogProps) {
  const [name, setName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) return;
    const created = createCategory(businessSlug, name);
    if (!created) {
      toast.error("Escribe un nombre para la categoría.");
      return;
    }
    setName("");
    toast.success("Categoría creada.");
  }

  function startEditing(category: Category) {
    setEditingId(category.id);
    setEditingName(category.name);
  }

  function saveEditing() {
    if (!editingId) return;
    renameCategory(businessSlug, editingId, editingName);
    setEditingId(null);
    setName("");
    toast.success("Categoría renombrada.");
  }

  function handleDelete(category: Category) {
    const removed = deleteCategory(businessSlug, category.id);
    if (removed) {
      toast.success("Categoría eliminada.");
    } else {
      toast.error("Mueve sus productos a otra categoría antes de eliminarla.");
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Categorías del catálogo"
      description="Organiza el menú o la colección que verán tus clientes y tu equipo."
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
          <Button type="submit" disabled={!name.trim()}>
            <Plus className="size-4" aria-hidden />
            Crear
          </Button>
        </div>
      </form>

      <div className="mt-5 space-y-2">
        {categories.map((category) => {
          const count = products.filter((product) => product.categoryId === category.id).length;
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
                        {count} producto{count === 1 ? "" : "s"}
                        {category.description ? ` · ${category.description}` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Renombrar ${category.name}`}
                        onClick={() => startEditing(category)}
                        className="size-11 min-h-11"
                      >
                        <Pencil className="size-3.5 text-muted" aria-hidden />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Eliminar ${category.name}`}
                        disabled={count > 0}
                        title={count > 0 ? "Mueve sus productos antes de eliminar" : "Eliminar categoría"}
                        onClick={() => handleDelete(category)}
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
        })}
      </div>

      <div className="mt-5 flex justify-end border-t border-line pt-4">
        <Button variant="secondary" onClick={onClose}>
          Listo
        </Button>
      </div>
    </Dialog>
  );
}
