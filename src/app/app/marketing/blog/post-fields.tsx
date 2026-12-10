import { Field, TextArea } from "@/components/ui/form";

type V = { title?: string; slug?: string; excerpt?: string | null; body?: string; coverUrl?: string | null };

export function PostFields({ v = {} }: { v?: V }) {
  return (
    <>
      <Field name="title" label="Título" required defaultValue={v.title} maxLength={160} />
      <Field name="slug" label="Enlace" defaultValue={v.slug} hint="Se genera a partir del título si lo dejas vacío. Ejemplo: como-financiar-tu-vehiculo" />
      <TextArea name="excerpt" label="Resumen" rows={2} defaultValue={v.excerpt ?? undefined} maxLength={300} hint="Aparece en el listado del blog." />
      <Field name="coverUrl" label="Imagen de portada (enlace https)" type="url" defaultValue={v.coverUrl ?? undefined} />
      <TextArea name="body" label="Contenido" required rows={16} defaultValue={v.body}
        hint='Texto plano. Separa los párrafos con una línea en blanco; empieza una línea con "## " para un subtítulo.' />
    </>
  );
}
