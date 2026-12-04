export default function PlanificacionLoading() {
  return (
    <div className="flex h-full min-h-0 flex-col gap-3 px-6 pb-4 pt-2">
      <div className="flex items-center gap-3">
        <div className="h-7 w-40 animate-pulse rounded-lg bg-white" />
        <div className="ml-auto h-9 w-72 animate-pulse rounded-2xl bg-white" />
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_15rem] gap-3">
        <div className="grid grid-cols-3 gap-3">
          {["violet", "sky", "amber"].map((tone) => (
            <div
              key={tone}
              className="flex animate-pulse flex-col gap-3 rounded-2xl border border-t-4 border-slate-100 border-t-violet-200 bg-white p-3"
            >
              <div className="h-4 w-2/3 rounded bg-slate-100" />
              <div className="h-24 rounded-xl bg-slate-50" />
              <div className="h-24 rounded-xl bg-slate-50" />
            </div>
          ))}
        </div>
        <div className="animate-pulse rounded-2xl border border-t-4 border-fuchsia-100 border-t-fuchsia-300 bg-fuchsia-50/60" />
      </div>
    </div>
  );
}
