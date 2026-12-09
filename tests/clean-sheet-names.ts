import { prisma } from "../src/lib/db/prisma";

async function main() {
  const sheets = await prisma.worksheet.findMany();
  for (const s of sheets) {
    if (s.name.includes("sheets.tabs.sheet")) {
      const cleanName = s.name.replace(/^sheets\.tabs\.sheet(\d*)$/i, (_, num) => `Sheet${num || s.position}`);
      await prisma.worksheet.update({
        where: { id: s.id },
        data: { name: cleanName },
      });
      console.log(`Cleaned worksheet: ${s.name} -> ${cleanName}`);
    }
  }

  // Also clean inside snapshots
  const snapshots = await prisma.workbookSnapshot.findMany();
  for (const snap of snapshots) {
    const snapData = snap.snapshotData as any;
    let modified = false;
    if (snapData?.sheets) {
      for (const [key, sData] of Object.entries<any>(snapData.sheets)) {
        if (sData?.name && sData.name.includes("sheets.tabs.sheet")) {
          sData.name = sData.name.replace(/^sheets\.tabs\.sheet(\d*)$/i, (_: string, num: string) => `Sheet${num || 1}`);
          modified = true;
        }
      }
    }
    if (modified) {
      await prisma.workbookSnapshot.update({
        where: { id: snap.id },
        data: { snapshotData: snapData },
      });
      console.log(`Cleaned snapshot ID ${snap.id}`);
    }
  }
}

main().catch(console.error).finally(() => prisma.$disconnect());
