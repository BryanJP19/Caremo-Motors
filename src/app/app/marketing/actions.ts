"use server";

import { redirect } from "next/navigation";
import { action, zs } from "@/server/action";
import { campaignSchema, saveCampaign } from "@/server/modules/ops/marketing";

export const createCampaignAction = action(campaignSchema, async (ctx, d) => {
  const c = await saveCampaign(ctx, d);
  redirect(`/app/marketing/${c.id}`);
});

export const updateCampaignAction = action(campaignSchema.extend({ id: zs.id }), async (ctx, { id, ...d }) => {
  await saveCampaign(ctx, d, id);
  return { message: "Campaña actualizada." };
});
