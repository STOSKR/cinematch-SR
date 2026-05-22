import { NextResponse } from "next/server";
import { loadDatasetUsers } from "@/lib/users";

export const runtime = "nodejs";

export async function GET() {
  try {
    const users = await loadDatasetUsers();

    return NextResponse.json({
      source: "data/processed/usuarios.csv",
      users,
    });
  } catch {
    return NextResponse.json(
      {
        source: "fallback",
        users: [],
        error: "No se pudieron cargar los usuarios del dataset.",
      },
      { status: 500 },
    );
  }
}
