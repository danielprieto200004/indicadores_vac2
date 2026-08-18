import { requireMember } from "@/server/auth/guards";
import { getReportData } from "@/server/repositories/report";
import { ReportSheet } from "@/components/reportes/report-sheet";

export const metadata = { title: "Reportes" };

export default async function ReportesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const profile = await requireMember();
  const sp = await searchParams;
  const year = typeof sp.anio === "string" ? Number(sp.anio) : undefined;

  const data = await getReportData(profile, Number.isFinite(year) ? year : undefined);

  return (
    <>
      <div className="no-print bg-layer px-6 pb-4 pt-5">
        <div className="text-xs text-tx-2">Gestión</div>
        <h1 className="mt-1.5 text-[28px] font-normal leading-tight">Reportes</h1>
      </div>

      <ReportSheet data={data} />
    </>
  );
}
