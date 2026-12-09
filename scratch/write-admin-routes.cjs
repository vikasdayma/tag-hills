const fs = require('fs');
const path = require('path');
const base = 'E:/univer test/src/app/api/admin';
function w(rel, code) {
  const full = path.join(base, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, code, 'utf8');
  console.log('wrote:', rel);
}
w('roles/route.ts', 'import { NextRequest, NextResponse } from " next/server\;import { prisma } from \@/lib/db/prisma\;import { requireAdmin } from \@/lib/auth/require-auth\;import { logAudit } from \@/lib/audit/logger\;export async function GET(req) { try { await requireAdmin(req); const roles = await prisma.role.findMany({ include: { _count: { select: { userRoles: true } } }, orderBy: { createdAt: \desc\ } }); return NextResponse.json({ roles }); } catch(err) { if(err.statusCode) return err.toResponse(); return NextResponse.json({error:\Internal server error\},{status:500}); } }export async function POST(req) { try { const session = await requireAdmin(req); const { name, description } = await req.json(); if (!name) return NextResponse.json({ error: \name required\ }, { status: 400 }); const role = await prisma.role.create({ data: { name, description } }); await logAudit({ actorId: session.sub, actorName: session.username, action: \ROLE_CREATED\, targetType: \ROLE\, targetId: role.id, targetDescription: \Created role \ + name }); return NextResponse.json({ role }, { status: 201 }); } catch(err) { if(err.statusCode) return err.toResponse(); return NextResponse.json({error:\Internal server error\},{status:500}); } }');
console.log('done');
