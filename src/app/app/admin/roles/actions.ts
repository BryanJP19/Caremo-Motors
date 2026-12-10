"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { action, zs } from "@/server/action";
import { saveRole } from "@/server/modules/admin/service";

export const saveRoleAction = action(
  z.object({ id: zs.optId, name: zs.text(60), description: zs.optText(300), permissions: z.array(z.string()).default([]) }),
  async (ctx, d) => {
    const r = await saveRole(ctx, d);
    if (!d.id) redirect(`/app/admin/roles/${r.id}`);
    return { message: "Rol guardado. Los cambios aplican en la próxima petición de cada usuario." };
  },
);
