/**
 * Seed de DEMOSTRACIÓN. Solo para entornos de prueba o capacitación, nunca en la base de producción.
 *
 * - Usa los mismos servicios que la aplicación (validaciones, auditoría, automatizaciones),
 *   así que los datos respetan todas las reglas del negocio.
 * - Todo queda identificado: clientes y proveedores con "(Demo)", VIN que empiezan por "DEMO",
 *   correos @demo.caremo.local y un registro de auditoría "seed_demo" que activa la etiqueta
 *   "Demo" en el dashboard.
 * - No se ejecuta si NODE_ENV=production, salvo que DEMO_SEED_ALLOW=1.
 * - Es de una sola vez: si ya existe el registro "seed_demo", no hace nada.
 *
 * Uso: npm run db:seed:demo  (requiere haber corrido antes npm run db:seed)
 */
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { db } from "../src/server/db";
import { buildCtx } from "../src/server/auth/service";
import { audit } from "../src/server/audit";
import { createVehicle, addVehicleCost } from "../src/server/modules/inventory/vehicles";
import { createSupplier } from "../src/server/modules/purchases/service";
import { createLead, moveOpportunity } from "../src/server/modules/crm/service";
import { createQuotation, createSale, deliverSale, markQuotation, recordPayment } from "../src/server/modules/sales/service";
import { createBankAccount, recordExpense } from "../src/server/modules/finance/service";
import { createUser } from "../src/server/modules/admin/service";
import { saveCampaign } from "../src/server/modules/ops/marketing";
import { savePost, setPostPublished } from "../src/server/modules/site/blog";
import { isoDay } from "../src/lib/format";

const VEHICLES = [
  ["Toyota", "Corolla", 2021, "LE", "SEDAN", 38_500, "GASOLINE", "AUTOMATIC", 1_085_000, 865_000, "Blanco"],
  ["Toyota", "RAV4", 2020, "XLE", "SUV", 52_300, "GASOLINE", "AUTOMATIC", 1_590_000, 1_270_000, "Gris"],
  ["Honda", "CR-V", 2019, "EX", "SUV", 61_200, "GASOLINE", "CVT", 1_390_000, 1_120_000, "Negro"],
  ["Hyundai", "Tucson", 2022, "GLS", "SUV", 24_800, "GASOLINE", "AUTOMATIC", 1_650_000, 1_350_000, "Azul"],
  ["Kia", "Sportage", 2021, "LX", "SUV", 33_900, "GASOLINE", "AUTOMATIC", 1_420_000, 1_150_000, "Rojo"],
  ["Toyota", "Hilux", 2020, "SR5 4x4", "PICKUP", 71_000, "DIESEL", "MANUAL", 2_150_000, 1_780_000, "Plata"],
  ["Nissan", "Frontier", 2019, "LE", "PICKUP", 80_400, "DIESEL", "AUTOMATIC", 1_690_000, 1_380_000, "Blanco"],
  ["Honda", "Civic", 2020, "EX", "SEDAN", 45_100, "GASOLINE", "CVT", 1_150_000, 920_000, "Gris"],
  ["Hyundai", "Elantra", 2021, "SEL", "SEDAN", 29_600, "GASOLINE", "AUTOMATIC", 1_020_000, 810_000, "Blanco"],
  ["Mitsubishi", "Montero Sport", 2018, "GLS", "SUV", 92_700, "DIESEL", "AUTOMATIC", 1_480_000, 1_200_000, "Negro"],
  ["Kia", "Picanto", 2022, "EX", "HATCHBACK", 15_300, "GASOLINE", "AUTOMATIC", 690_000, 540_000, "Rojo"],
  ["Jeep", "Wrangler", 2019, "Sport", "SUV", 58_800, "GASOLINE", "AUTOMATIC", 2_390_000, 1_960_000, "Verde"],
] as const;

const PEOPLE = [
  ["Ana", "Martínez"], ["Luis", "Peña"], ["Carmen", "Rosario"], ["José", "Almonte"], ["Rosa", "Guzmán"],
  ["Pedro", "Familia"], ["Yesenia", "Cabral"], ["Ramón", "Tejada"], ["Laura", "Vásquez"], ["Miguel", "Batista"],
] as const;

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);
// Siempre cumple la política (mayúscula, minúscula y número), sea cual sea el sufijo aleatorio.
const pwd = () => `Demo-${randomBytes(9).toString("base64url")}7a`;

async function main() {
  if (process.env.NODE_ENV === "production" && process.env.DEMO_SEED_ALLOW !== "1") {
    throw new Error("Seed de demostración bloqueado en producción. Usa una base de datos de prueba (o DEMO_SEED_ALLOW=1 si de verdad es un entorno de demo).");
  }
  if (await db.auditLog.findFirst({ where: { action: "seed_demo" } })) {
    console.log("Los datos de demostración ya están cargados. Nada que hacer.");
    return;
  }
  const admin = await db.user.findFirst({ where: { roles: { some: { role: { key: "superadmin" } } } }, orderBy: { createdAt: "asc" } });
  if (!admin) throw new Error("Primero ejecuta el seed base: npm run db:seed");
  const ctx = await buildCtx(admin.id);
  if (!ctx) throw new Error("No se pudo construir el contexto del administrador.");

  // Sucursal adicional y equipo comercial
  const main = (await db.branch.findFirst({ orderBy: { createdAt: "asc" } }))!;
  const santiago = await db.branch.upsert({
    where: { code: "DEMO-STI" },
    create: { code: "DEMO-STI", name: "Santiago (Demo)", city: "Santiago", address: "Av. 27 de Febrero, Santiago (dirección de demostración)" },
    update: {},
  });
  if (!(await db.cashRegister.findFirst({ where: { branchId: santiago.id } }))) {
    await db.cashRegister.create({ data: { branchId: santiago.id, name: "Caja Santiago (Demo)" } });
  }
  const sellerRole = await db.role.findUniqueOrThrow({ where: { key: "seller" } });
  const credentials: string[] = [];
  const sellers = [];
  for (const [name, email, branch] of [["Carlos Reyes (Demo)", "carlos@demo.caremo.local", main.id], ["Marta Díaz (Demo)", "marta@demo.caremo.local", santiago.id]] as const) {
    const password = pwd();
    sellers.push(await createUser(ctx, { name, email, password, roleIds: [sellerRole.id], branchIds: [branch], allBranches: false }));
    credentials.push(`${email} / ${password}`);
  }

  const supplier = await createSupplier(ctx, { type: "DEALER", name: "Importadora del Caribe (Demo)", phone: "809-555-0100", country: "DO" });
  await createSupplier(ctx, { type: "WORKSHOP", name: "Taller Mecánico Central (Demo)", phone: "809-555-0101", country: "DO", services: "Mecánica, pintura" });

  for (const [name, type, rate] of [["Banco Ejemplo (Demo)", "BANK", 13.5], ["Cooperativa Ejemplo (Demo)", "COOPERATIVE", 15.9]] as const) {
    await db.financialInstitution.upsert({ where: { name }, create: { name, type, defaultRate: rate }, update: {} });
  }
  const bank = await createBankAccount(ctx, { name: "Cuenta operativa (Demo)", bankName: "Banco Ejemplo", accountNumber: "0000-DEMO-0001", currency: "DOP", openingBalance: 2_500_000 });

  // Inventario publicado, con costos de adquisición y preparación
  const vehicles = [];
  for (const [i, [brand, model, year, version, body, km, fuel, trans, price, cost, color]] of VEHICLES.entries()) {
    const v = await createVehicle(ctx, {
      vin: `DEMO${String(i + 1).padStart(13, "0")}`, brandName: brand, modelName: model, year, version, bodyType: body, mileage: km,
      fuel, transmission: trans, colorExt: color, condition: "USED", branchId: i % 3 === 2 ? santiago.id : main.id,
      listPrice: price, minPrice: Math.round(price * 0.94), status: "AVAILABLE", published: true, featured: i < 3,
      description: `Vehículo de demostración. ${brand} ${model} ${year} ${version}, ${color.toLowerCase()}, mantenimientos al día.`,
    });
    await addVehicleCost(ctx, { vehicleId: v.id, category: "ACQUISITION", description: "Compra (demo)", amount: cost, supplierId: supplier.id });
    await addVehicleCost(ctx, { vehicleId: v.id, category: "PREPARATION", description: "Preparación y detallado (demo)", amount: 18_000 + i * 1_500 });
    vehicles.push(v);
  }

  const campaign = await saveCampaign(ctx, {
    code: "demo-jeepetas", name: "Jeepetas de temporada (Demo)", channel: "INSTAGRAM", kind: "CAMPAIGN",
    budget: 60_000, spent: 42_500, startDate: isoDay(daysAgo(45)), status: "ACTIVE", description: "Campaña de demostración.",
  });

  // Prospectos: cada uno crea cliente y oportunidad (los vendedores se asignan por automatización)
  const leads = [];
  for (const [i, [first, last]] of PEOPLE.entries()) {
    const r = await createLead(null, {
      fullName: `${first} ${last} (Demo)`, phone: `809-555-${String(2000 + i)}`, email: `${first.toLowerCase()}.${i}@demo.caremo.local`,
      vehicleId: vehicles[i % vehicles.length].id, source: i % 3 === 0 ? "SOCIAL" : i % 3 === 1 ? "WEBSITE" : "WALK_IN",
      campaignCode: i % 3 === 0 ? campaign.code : undefined, message: "Prospecto de demostración.", marketingConsent: i % 2 === 0,
    });
    await db.lead.update({ where: { id: r.lead.id }, data: { createdAt: daysAgo(80 - i * 7) } });
    leads.push(r);
  }
  const stages = ["CONTACTED", "QUALIFIED", "INTERESTED", "VISIT_SCHEDULED", "TEST_DRIVE", "QUOTE_SENT", "NEGOTIATION"] as const;
  for (const [i, l] of leads.slice(3).entries()) {
    for (const s of stages.slice(0, i + 1)) await moveOpportunity(ctx, l.opp.id, s);
  }

  // Ventas: cotización aceptada → venta → cobros; algunas entregadas
  const plans = [
    { lead: 0, pay: [0.3, 0.7], deliver: true, ago: 70 },
    { lead: 1, pay: [1], deliver: true, ago: 40 },
    { lead: 2, pay: [0.25], deliver: false, ago: 12 },
  ];
  for (const p of plans) {
    const l = leads[p.lead];
    const v = vehicles[p.lead];
    const price = Number(v.listPrice);
    const q = await createQuotation(ctx, { customerId: l.customer.id, vehicleId: v.id, opportunityId: l.opp.id, price, discount: 15_000, validDays: 7 });
    await markQuotation(ctx, q.id, "SENT");
    await markQuotation(ctx, q.id, "ACCEPTED");
    const sale = await createSale(ctx, { vehicleId: v.id, customerId: l.customer.id, quotationId: q.id, opportunityId: l.opp.id, price, discount: 15_000, sellerId: sellers[p.lead % 2].id });
    const net = price - 15_000;
    for (const [n, share] of p.pay.entries()) {
      await recordPayment(ctx, { saleId: sale.id, amount: Math.round(net * share), method: "TRANSFER", bankAccountId: bank.id, reference: `DEMO-${p.lead}-${n}`, isDownPayment: n === 0 && p.pay.length > 1 });
    }
    if (p.deliver) await deliverSale(ctx, sale.id, { note: "Entrega de demostración" });
    await db.sale.update({ where: { id: sale.id }, data: { createdAt: daysAgo(p.ago) } });
  }

  // Gastos operativos
  const cats = await db.expenseCategory.findMany({ where: { code: { in: ["ADS", "UTILITIES", "RENT"] } } });
  for (const [i, c] of cats.entries()) {
    await recordExpense(ctx, {
      categoryId: c.id, branchId: main.id, description: `${c.name} (demo)`, amount: [42_500, 18_300, 85_000][i] ?? 10_000,
      date: isoDay(daysAgo(10 + i * 5)), payNow: "BANK", bankAccountId: bank.id,
    });
  }

  const post = await savePost(ctx, {
    title: "Qué revisar antes de comprar un vehículo usado",
    excerpt: "Artículo de demostración: una lista corta para tu próxima visita.",
    body: "Este es un artículo de demostración. Sustitúyelo por contenido del dealer.\n\n## Documentos\n\nPide la matrícula y verifica que el número de chasis coincida con el vehículo.\n\n## Prueba de manejo\n\nConduce en ciudad y en carretera, y escucha frenos y suspensión.",
  });
  await setPostPublished(ctx, post.id, true);

  await audit(db, ctx, { action: "seed_demo", entity: "system", summary: "Datos de demostración cargados" });
  console.log("Datos de demostración cargados: 12 vehículos, 10 prospectos, 3 ventas, gastos, campaña y un artículo.");
  console.log("Vendedores de prueba (las contraseñas se muestran solo ahora):");
  for (const c of credentials) console.log(`  ${c}`);
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => db.$disconnect());
