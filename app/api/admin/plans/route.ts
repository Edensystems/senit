import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

function requireAdmin(s:any){ if(!s || s.role!=="ADMIN") throw Object.assign(new Error("Forbidden"),{status:403}); }

export async function GET(){
  const session = await getSession();
  try{ requireAdmin(session);}catch(e:any){ return NextResponse.json({error:e.message},{status:e.status||403});}
  const plans = await prisma.subscriptionPlan.findMany({ orderBy:{ displayOrder:"asc"}});
  return NextResponse.json({ plans: plans.map(p=>({...p, price:p.price.toString()}))});
}
