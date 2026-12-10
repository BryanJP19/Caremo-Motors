import type { Tone } from "@/components/ui/kit";

type L = Record<string, string>;
type T = Record<string, Tone>;

export const VEHICLE_STATUS: L = {
  ACQUISITION_IN_PROGRESS: "En adquisición",
  ACQUIRED: "Adquirido",
  IN_TRANSIT: "En tránsito",
  RECEIVED: "Recibido",
  IN_INSPECTION: "En inspección",
  IN_REPAIR: "En reparación",
  READY_FOR_SALE: "Listo para venta",
  AVAILABLE: "Disponible",
  RESERVED: "Reservado",
  IN_NEGOTIATION: "En negociación",
  SOLD: "Vendido",
  DELIVERED: "Entregado",
  WITHDRAWN: "Retirado",
};
export const VEHICLE_STATUS_ORDER = Object.keys(VEHICLE_STATUS);
export const VEHICLE_STATUS_TONE: T = {
  ACQUISITION_IN_PROGRESS: "neutral", ACQUIRED: "neutral", IN_TRANSIT: "neutral", RECEIVED: "neutral",
  IN_INSPECTION: "amber", IN_REPAIR: "amber", READY_FOR_SALE: "blue", AVAILABLE: "green",
  RESERVED: "amber", IN_NEGOTIATION: "blue", SOLD: "dark", DELIVERED: "dark", WITHDRAWN: "red",
};

export const BODY_TYPE: L = { SEDAN: "Sedán", SUV: "SUV / Jeepeta", PICKUP: "Camioneta", HATCHBACK: "Hatchback", COUPE: "Coupé", VAN: "Van", MINIVAN: "Minivan", CONVERTIBLE: "Convertible", OTHER: "Otro" };
export const FUEL: L = { GASOLINE: "Gasolina", DIESEL: "Diésel", HYBRID: "Híbrido", ELECTRIC: "Eléctrico", LPG: "GLP" };
export const TRANSMISSION: L = { AUTOMATIC: "Automática", MANUAL: "Manual", CVT: "CVT" };
export const DRIVETRAIN: L = { FWD: "Delantera", RWD: "Trasera", AWD: "AWD", "4WD": "4x4" };
export const CONDITION: L = { NEW: "Nuevo", USED: "Usado", CERTIFIED: "Certificado" };

export const COST_CATEGORY: L = { ACQUISITION: "Adquisición", TRANSPORT: "Transporte", CUSTOMS: "Aduanas", TAXES: "Impuestos y tasas", REPAIR: "Reparaciones", PREPARATION: "Preparación", OTHER: "Otros" };

export const MOVEMENT_TYPE: L = {
  CREATED: "Registro", STATUS_CHANGE: "Cambio de estado", TRANSFER: "Traslado", RESERVED: "Reserva", RESERVATION_RELEASED: "Reserva liberada",
  SOLD: "Venta", SALE_CANCELLED: "Venta anulada", DELIVERED: "Entrega", PRICE_CHANGE: "Cambio de precio", WITHDRAWN: "Retiro",
};

export const PURCHASE_STATUS: L = { DRAFT: "Borrador", PENDING_APPROVAL: "Pendiente de aprobación", APPROVED: "Aprobada", REJECTED: "Rechazada", RECEIVED: "Recibida", CANCELLED: "Cancelada" };
export const PURCHASE_STATUS_TONE: T = { DRAFT: "neutral", PENDING_APPROVAL: "amber", APPROVED: "blue", REJECTED: "red", RECEIVED: "green", CANCELLED: "neutral" };

export const SUPPLIER_TYPE: L = { DEALER: "Dealer", AUCTION: "Subasta", INDIVIDUAL: "Particular", IMPORTER: "Importador", WORKSHOP: "Taller", PARTS: "Repuestos", SERVICES: "Servicios", OTHER: "Otro" };

export const LEAD_SOURCE: L = { WEBSITE: "Página web", WHATSAPP: "WhatsApp", SOCIAL: "Redes sociales", CALL: "Llamada", WALK_IN: "Visita física", REFERRAL: "Referido", CAMPAIGN: "Campaña", OTHER: "Otro" };
export const LEAD_STATUS: L = { NEW: "Nuevo", CONTACTED: "Contactado", QUALIFIED: "Calificado", CONVERTED: "Convertido", DISQUALIFIED: "Descartado" };
export const LEAD_STATUS_TONE: T = { NEW: "blue", CONTACTED: "neutral", QUALIFIED: "amber", CONVERTED: "green", DISQUALIFIED: "red" };
export const CONTACT_METHOD: L = { PHONE: "Llamada", WHATSAPP: "WhatsApp", EMAIL: "Correo", IN_PERSON: "En persona" };

export const STAGES = ["NEW", "CONTACTED", "QUALIFIED", "INTERESTED", "VISIT_SCHEDULED", "TEST_DRIVE", "QUOTE_SENT", "NEGOTIATION", "WON", "LOST"] as const;
export const STAGE: L = {
  NEW: "Nuevo prospecto", CONTACTED: "Contactado", QUALIFIED: "Calificado", INTERESTED: "Interesado", VISIT_SCHEDULED: "Visita programada",
  TEST_DRIVE: "Prueba de manejo", QUOTE_SENT: "Cotización enviada", NEGOTIATION: "Negociación", WON: "Venta ganada", LOST: "Venta perdida",
};
export const STAGE_PROBABILITY: Record<string, number> = { NEW: 10, CONTACTED: 15, QUALIFIED: 25, INTERESTED: 35, VISIT_SCHEDULED: 45, TEST_DRIVE: 55, QUOTE_SENT: 65, NEGOTIATION: 80, WON: 100, LOST: 0 };

export const ACTIVITY_TYPE: L = { CALL: "Llamada", MEETING: "Reunión", TASK: "Tarea", NOTE: "Nota", EMAIL: "Correo", WHATSAPP: "WhatsApp", VISIT: "Visita", TEST_DRIVE: "Prueba de manejo" };

export const QUOTATION_STATUS: L = { DRAFT: "Borrador", SENT: "Enviada", ACCEPTED: "Aceptada", REJECTED: "Rechazada", EXPIRED: "Vencida", CONVERTED: "Convertida en venta" };
export const QUOTATION_STATUS_TONE: T = { DRAFT: "neutral", SENT: "blue", ACCEPTED: "green", REJECTED: "red", EXPIRED: "neutral", CONVERTED: "dark" };
export const SALE_STATUS: L = { OPEN: "Saldo pendiente", PAID: "Pagada, por entregar", DELIVERED: "Entregada", CANCELLED: "Anulada" };
export const SALE_STATUS_TONE: T = { OPEN: "amber", PAID: "blue", DELIVERED: "green", CANCELLED: "red" };
export const PAYMENT_METHOD: L = { CASH: "Efectivo", TRANSFER: "Transferencia", CHECK: "Cheque", CARD: "Tarjeta", FINANCING: "Financiamiento", TRADE_IN: "Vehículo en parte de pago" };
export const RESERVATION_STATUS: L = { ACTIVE: "Activa", CONVERTED: "Convertida", EXPIRED: "Vencida", CANCELLED: "Cancelada" };
export const COMMISSION_STATUS: L = { PENDING: "Pendiente", APPROVED: "Aprobada", PAID: "Pagada", VOID: "Anulada" };
export const COMMISSION_STATUS_TONE: T = { PENDING: "amber", APPROVED: "blue", PAID: "green", VOID: "red" };

export const FINANCING_STATUS: L = { DRAFT: "Borrador", SUBMITTED: "Enviada", IN_REVIEW: "En evaluación", APPROVED: "Aprobada", REJECTED: "Rechazada", DISBURSED: "Desembolsada", CANCELLED: "Cancelada" };
export const FINANCING_STATUS_TONE: T = { DRAFT: "neutral", SUBMITTED: "blue", IN_REVIEW: "amber", APPROVED: "green", REJECTED: "red", DISBURSED: "dark", CANCELLED: "neutral" };

export const TX_TYPE: L = { INCOME: "Ingreso", EXPENSE: "Egreso", TRANSFER_IN: "Transferencia recibida", TRANSFER_OUT: "Transferencia enviada", ADJUSTMENT_IN: "Ajuste (+)", ADJUSTMENT_OUT: "Ajuste (−)" };
export const DEBT_STATUS: L = { OPEN: "Pendiente", PARTIAL: "Abonada", PAID: "Saldada", VOID: "Anulada" };
export const DEBT_STATUS_TONE: T = { OPEN: "amber", PARTIAL: "blue", PAID: "green", VOID: "neutral" };
export const EXPENSE_STATUS: L = { PAID: "Pagado", PENDING: "Por pagar", VOID: "Anulado" };

export const MAINTENANCE_TYPE: L = { PREPARATION: "Preparación", INSPECTION: "Inspección", REPAIR: "Reparación", PREVENTIVE: "Preventivo" };
export const MAINTENANCE_STATUS: L = { OPEN: "Abierta", IN_PROGRESS: "En proceso", COMPLETED: "Completada", CANCELLED: "Cancelada" };
export const MAINTENANCE_STATUS_TONE: T = { OPEN: "neutral", IN_PROGRESS: "amber", COMPLETED: "green", CANCELLED: "red" };

export const APPOINTMENT_TYPE: L = { VISIT: "Visita", TEST_DRIVE: "Prueba de manejo", MEETING: "Reunión", FOLLOW_UP: "Seguimiento", DELIVERY: "Entrega", MAINTENANCE: "Mantenimiento", INTERNAL: "Interna" };
export const APPOINTMENT_STATUS: L = { SCHEDULED: "Programada", CONFIRMED: "Confirmada", DONE: "Realizada", CANCELLED: "Cancelada", NO_SHOW: "No asistió" };

export const PRIORITY: L = { LOW: "Baja", NORMAL: "Normal", HIGH: "Alta", URGENT: "Urgente" };
export const PRIORITY_TONE: T = { LOW: "neutral", NORMAL: "neutral", HIGH: "amber", URGENT: "red" };
export const NOTIF_CATEGORY: L = { SALES: "Ventas", CUSTOMERS: "Clientes", INVENTORY: "Inventario", FINANCE: "Finanzas", APPOINTMENTS: "Citas", TASKS: "Tareas", APPROVALS: "Aprobaciones", SYSTEM: "Sistema" };

export const EMPLOYEE_STATUS: L = { ACTIVE: "Activo", ON_LEAVE: "De permiso", TERMINATED: "Desvinculado" };
export const LEAVE_TYPE: L = { VACATION: "Vacaciones", PERMISSION: "Permiso", SICK: "Licencia médica", OTHER: "Otro" };
export const APPROVAL_STATUS: L = { PENDING: "Pendiente", APPROVED: "Aprobado", REJECTED: "Rechazado", CANCELLED: "Cancelado" };
export const CAMPAIGN_STATUS: L = { DRAFT: "Borrador", ACTIVE: "Activa", PAUSED: "Pausada", FINISHED: "Finalizada" };
export const CAMPAIGN_CHANNEL: L = { FACEBOOK: "Facebook", INSTAGRAM: "Instagram", GOOGLE: "Google", WHATSAPP: "WhatsApp", EMAIL: "Correo", RADIO: "Radio / TV", EVENT: "Evento", OTHER: "Otro" };

export const opts = (l: L) => Object.entries(l).map(([value, label]) => ({ value, label }));
