"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { action, zs } from "@/server/action";
import { blogSchema, savePost, setPostPublished } from "@/server/modules/site/blog";

export const createPostAction = action(blogSchema, async (ctx, d) => {
  const p = await savePost(ctx, d);
  redirect(`/app/marketing/blog/${p.id}`);
});

export const updatePostAction = action(blogSchema.extend({ id: zs.id }), async (ctx, { id, ...d }) => {
  await savePost(ctx, d, id);
  return { message: "Artículo guardado." };
});

export const publishPostAction = action(z.object({ id: zs.id, published: z.enum(["1", "0"]) }), async (ctx, d) => {
  await setPostPublished(ctx, d.id, d.published === "1");
  return { message: d.published === "1" ? "Artículo publicado." : "Artículo retirado de la web." };
});
