import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button, Dialog, Input, toast } from "@/design/components/ui";
import { ApiError, api } from "@/lib/api";
import { categoryFormSchema, type CategoryFormValues } from "./schemas";
import type { Category } from "./types";

export interface CategoryDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (category: Category) => void;
}

export function CategoryDialog({ open, onClose, onCreated }: CategoryDialogProps) {
  const queryClient = useQueryClient();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: { name: "", position: "0" },
  });

  useEffect(() => {
    if (open) reset({ name: "", position: "0" });
  }, [open, reset]);

  const mutation = useMutation({
    mutationFn: (values: CategoryFormValues) =>
      api.post<Category>("/categories", {
        name: values.name.trim(),
        position: values.position ? Number(values.position) : 0,
      }),
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: ["categories"] });
      toast.success(`Categoría "${created.name}" creada`);
      onCreated?.(created);
      onClose();
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        toast.error(err.problem.detail ?? err.problem.title);
      } else {
        toast.error("No se pudo crear la categoría");
      }
    },
  });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Nueva categoría"
      description="Agrupa productos en el inventario y el punto de venta."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            type="submit"
            form="quick-category-form"
            loading={mutation.isPending}
          >
            Crear categoría
          </Button>
        </>
      }
    >
      <form
        id="quick-category-form"
        onSubmit={handleSubmit((vals) => mutation.mutate(vals))}
        className="space-y-4"
      >
        <Input
          label="Nombre"
          placeholder="Bebidas calientes"
          error={errors.name?.message}
          {...register("name")}
        />
        <Input
          label="Orden (posición)"
          type="number"
          inputMode="numeric"
          error={errors.position?.message}
          {...register("position")}
        />
      </form>
    </Dialog>
  );
}
