import dynamic from "next/dynamic";

const InspectorDashboard = dynamic(
  () =>
    import("@/components/dev-inspector/inspector-dashboard").then(
      (mod) => mod.InspectorDashboard
    ),
  {
    ssr: false,
    loading: () => (
      <div className="h-screen w-full flex items-center justify-center bg-slate-950 text-slate-100">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 border-3 border-sky-500 border-t-transparent rounded-full animate-spin" />
          <span className="text-xs font-mono text-slate-400">Loading Univer Engine Inspector...</span>
        </div>
      </div>
    ),
  }
);

export default function UniverInspectorPage() {
  return <InspectorDashboard />;
}
