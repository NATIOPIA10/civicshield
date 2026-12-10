import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "../../components/icons";
import { PageHeader } from "../../components/ui";
import { areaMapSearchLink, directionsLink, googleMapsDirectionsLink } from "../../mapLinks";
import { TaskPriorityBadge, TaskStatusBadge } from "../components/StatusBadge";
import { WorkerTasksMap } from "../components/WorkerTasksMap";
import { useWorkerAuth } from "../context/WorkerAuthContext";
import { useWorkerData } from "../context/WorkerDataContext";
import { isTaskOverdue } from "../utils/storage";

type MapFilter = "all" | "active" | "overdue" | "completed";

export function WorkerMapPage() {
  const { worker } = useWorkerAuth();
  const { loading, tasks, updateTaskProgress } = useWorkerData();
  const [filter, setFilter] = useState<MapFilter>("all");
  const [focusedTaskId, setFocusedTaskId] = useState<string | null>(null);

  const visibleTasks = useMemo(() => {
    const myTasks = worker ? tasks.filter((t) => t.workerId === worker.id) : tasks;
    return myTasks.filter((t) => {
      if (filter === "active") return t.status !== "completed";
      if (filter === "overdue") return isTaskOverdue(t.dueDate, t.status);
      if (filter === "completed") return t.status === "completed";
      return true;
    });
  }, [tasks, filter, worker]);

  if (loading) return <p className="text-muted">Loading work map...</p>;

  return (
    <div className="animate-enter space-y-6">
      <PageHeader
        title="Assigned Work Map"
        subtitle="See all your assigned field reports on the Dilla City map, focus any job, and launch turn-by-turn navigation directly from your mobile."
        actions={
          <Link to="/staff/worker/tasks" className="btn btn-secondary btn-sm">
            List view
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap" role="group" aria-label="Filter map tasks">
        {(
          [
            ["all", "All", tasks.length],
            ["active", "Active / To fix", tasks.filter((t) => t.status !== "completed").length],
            [
              "overdue",
              "Overdue",
              tasks.filter((t) => isTaskOverdue(t.dueDate, t.status)).length,
            ],
            ["completed", "Completed", tasks.filter((t) => t.status === "completed").length],
          ] as const
        ).map(([key, label, count]) => (
          <button
            key={key}
            type="button"
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
            className={`btn btn-sm ${filter === key ? "btn-primary" : "btn-ghost"}`}
          >
            {label} ({count})
          </button>
        ))}
      </div>

      <section className="card rounded-2xl p-4 sm:p-5">
        <WorkerTasksMap
          tasks={visibleTasks}
          workerId={worker?.id}
          workerName={worker?.name}
          focusedTaskId={focusedTaskId}
          heightClass="h-80 sm:h-[28rem]"
        />
      </section>

      <section aria-labelledby="map-queue-heading" className="space-y-3">
        <h2 id="map-queue-heading" className="text-lg font-bold text-ink">
          Field Dispatch Locations ({visibleTasks.length})
        </h2>

        {visibleTasks.length === 0 ? (
          <div className="card rounded-2xl p-8 text-center text-sm text-muted">
            No assigned work items match this filter.
          </div>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {visibleTasks.map((task) => {
              const hasPin = task.lat !== undefined && task.lng !== undefined;
              const overdue = isTaskOverdue(task.dueDate, task.status);
              const navUrl = hasPin
                ? googleMapsDirectionsLink(task.lat!, task.lng!)
                : areaMapSearchLink(task.area);

              return (
                <li
                  key={task.id}
                  className={`card rounded-2xl p-4 transition-shadow ${
                    focusedTaskId === task.id ? "border-civic shadow-md" : ""
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-xs font-bold text-civic">
                        {task.id}
                        {task.reportRef ? ` · ${task.reportRef}` : ""}
                      </p>
                      <h3 className="mt-0.5 font-bold text-ink">{task.title}</h3>
                      <p className="mt-1 flex items-center gap-1 text-xs font-medium text-muted">
                        <Icon name="pin" className="h-3.5 w-3.5 text-civic" />
                        {task.area}
                        {hasPin && ` (${task.lat!.toFixed(4)}, ${task.lng!.toFixed(4)})`}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {overdue && <span className="pill bg-alert-soft text-alert">Overdue</span>}
                      <TaskPriorityBadge priority={task.priority} />
                      <TaskStatusBadge status={task.status} />
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2 border-t border-line pt-3 sm:flex sm:flex-wrap">
                    {hasPin && (
                      <button
                        type="button"
                        onClick={() => setFocusedTaskId(task.id)}
                        className="btn btn-secondary btn-sm"
                      >
                        Show on map
                      </button>
                    )}
                    <a
                      href={navUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-primary btn-sm"
                    >
                      Go to map
                    </a>
                    {hasPin && (
                      <a
                        href={directionsLink(task.lat!, task.lng!)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-ghost btn-sm"
                      >
                        OSM directions
                      </a>
                    )}
                    <Link to={`/staff/worker/tasks/${task.id}`} className="btn btn-ghost btn-sm">
                      Open work
                    </Link>
                    {task.status === "pending" && (
                      <button
                        type="button"
                        onClick={() =>
                          void updateTaskProgress({
                            taskId: task.id,
                            status: "in_progress",
                            progressPercent: 25,
                            note: "Started field work from map.",
                          })
                        }
                        className="btn btn-secondary btn-sm"
                      >
                        Start work
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
