"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { action, zs } from "@/server/action";
import { decideLeave, employeeSchema, leaveSchema, requestLeave, saveEmployee, setEmployeeStatus, setGoal } from "@/server/modules/ops/hr";

export const createEmployeeAction = action(employeeSchema, async (ctx, d) => {
  const e = await saveEmployee(ctx, d);
  redirect(`/app/empleados/${e.id}`);
});

export const updateEmployeeAction = action(employeeSchema.extend({ id: zs.id }), async (ctx, { id, ...d }) => {
  await saveEmployee(ctx, d, id);
  return { message: "Ficha actualizada." };
});

export const employeeStatusAction = action(z.object({ id: zs.id, status: z.enum(["ACTIVE", "ON_LEAVE", "TERMINATED"]) }), async (ctx, d) => {
  await setEmployeeStatus(ctx, d.id, d.status);
  return { message: "Estado actualizado." };
});

export const requestLeaveAction = action(leaveSchema, async (ctx, d) => {
  await requestLeave(ctx, d);
  return { message: "Solicitud registrada." };
});

export const decideLeaveAction = action(z.object({ id: zs.id, status: z.enum(["APPROVED", "REJECTED"]) }), async (ctx, d) => {
  await decideLeave(ctx, d.id, d.status);
  return { message: d.status === "APPROVED" ? "Solicitud aprobada." : "Solicitud rechazada." };
});

export const goalAction = action(
  z.object({ employeeId: zs.id, period: z.string().regex(/^\d{4}-\d{2}$/, "Indica el mes."), unitsTarget: zs.int.min(0), amountTarget: zs.money }),
  async (ctx, d) => {
    const [year, month] = d.period.split("-").map(Number);
    await setGoal(ctx, { employeeId: d.employeeId, year, month, unitsTarget: d.unitsTarget, amountTarget: d.amountTarget });
    return { message: "Meta guardada." };
  },
);
