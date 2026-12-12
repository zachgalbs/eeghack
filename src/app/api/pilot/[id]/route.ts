import { STAGES, type Pilot, type Stage } from "@/lib/stages";

// In-memory demo store: resets when the server restarts.
const g = globalThis as unknown as { pilots?: Map<string, Pilot> };
const pilots = (g.pilots ??= new Map());
type Ctx = { params: Promise<{ id: string }> };
const read = (id: string): Pilot => pilots.get(id) ?? { stage: "pitched" };

export async function GET(_: Request, { params }: Ctx) {
  return Response.json(read((await params).id));
}

export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  const body = (await req.json().catch(() => null)) as Partial<Pilot> | null;
  if (!body?.stage || !STAGES.includes(body.stage as Stage)) return Response.json({ error: "bad stage" }, { status: 400 });
  const current = read(id);
  // Stages only move forward, so a re-opened report can't undo an order.
  const stage = STAGES.indexOf(body.stage) > STAGES.indexOf(current.stage) ? body.stage : current.stage;
  const next: Pilot = { stage, order: body.order ?? current.order };
  pilots.set(id, next);
  return Response.json(next);
}

export async function DELETE(_: Request, { params }: Ctx) {
  pilots.delete((await params).id);
  return Response.json({ stage: "pitched" });
}
