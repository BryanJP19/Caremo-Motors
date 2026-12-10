"use server";

import { z } from "zod";
import { action, zs } from "@/server/action";
import { appointmentSchema, completeTask, createAppointment, createTask, setAppointmentStatus, taskSchema } from "@/server/modules/ops/agenda";

export const createAppointmentAction = action(appointmentSchema, async (ctx, d) => {
  await createAppointment(ctx, d);
  return { message: "Cita agendada." };
});

export const appointmentStatusAction = action(z.object({ id: zs.id, status: z.enum(["CONFIRMED", "DONE", "CANCELLED", "NO_SHOW"]) }), async (ctx, d) => {
  await setAppointmentStatus(ctx, d.id, d.status);
});

export const createTaskAction = action(taskSchema, async (ctx, d) => {
  await createTask(ctx, d);
  return { message: "Tarea creada." };
});

export const completeTaskAction = action(z.object({ id: zs.id }), async (ctx, d) => {
  await completeTask(ctx, d.id);
});
